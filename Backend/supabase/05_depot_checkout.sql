-- Apply after 02 and 04. Existing orders and inventory retain their original values.
begin;
drop policy if exists "Admins can update orders" on public.orders;

drop policy if exists "Public profiles are viewable by everyone" on public.profiles;
drop policy if exists "Users and admins can update products" on public.products;
drop policy if exists "Users and admins can update orders" on public.orders;
drop policy if exists "Admins can update all orders" on public.orders;

create or replace function public.is_staff(p_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles
    where id = p_user_id and is_active and role in ('admin','shop_owner'));
$$;

create or replace function public.depot_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = auth.uid() and is_active and role = 'admin');
$$;
revoke all on function public.depot_admin() from public, anon;
grant execute on function public.depot_admin() to authenticated;

-- Only the admin can change account roles or activation. Staff can verify clinics.
create or replace function public.trg_protect_profile_fields()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    if (new.role, new.is_active, new.email, new.id) is distinct from (old.role, old.is_active, old.email, old.id)
      and not public.depot_admin() then raise exception 'Administrator access required'; end if;
    if new.is_verified is distinct from old.is_verified and not public.is_staff()
      then raise exception 'Staff verification required'; end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
alter policy "Users can view own profile or admins view all" on public.profiles to authenticated;
alter policy "Users can update their own profile or admins update all" on public.profiles to authenticated
  using (auth.uid() = id or public.depot_admin() or (public.is_staff() and role='doctor'))
  with check (auth.uid() = id or public.depot_admin() or (public.is_staff() and role='doctor'));
alter policy "Anyone can view active products" on public.products using (status <> 'inactive');
drop policy if exists "Staff view full inventory" on public.products;
create policy "Staff view full inventory" on public.products for select to authenticated using (public.is_staff());

alter table public.products
  add column if not exists price_before_gst numeric(14,2),
  add column if not exists unit text default 'Unit',
  add column if not exists mrp numeric(14,2);
alter table public.orders
  add column if not exists invoice_number text,
  add column if not exists invoice_date timestamptz,
  add column if not exists razorpay_order_id text,
  add column if not exists request_id uuid;
alter table public.order_items
  add column if not exists hsn_code text,
  add column if not exists gst_percentage numeric,
  add column if not exists batch_number text,
  add column if not exists expiry_date date,
  add column if not exists unit text,
  add column if not exists mrp numeric,
  add column if not exists brand text,
  add column if not exists line_number integer,
  add column if not exists taxable_amount numeric;
create unique index if not exists depot_invoice_number on public.orders(invoice_number);
create unique index if not exists depot_order_request on public.orders(user_id,request_id);
create index if not exists depot_orders_by_doctor on public.orders(user_id,created_at desc);
create index if not exists depot_order_lines on public.order_items(order_id);
create index if not exists depot_catalog_order on public.products(review_count desc nulls last, id) where status <> 'inactive';

create or replace function public.depot_product_price() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.price_before_gst is not null then
    if new.price_before_gst <= 0 or new.gst_percentage is null or new.gst_percentage not between 0 and 100
      then raise exception 'Check the selling price and GST rate'; end if;
    new.selling_price := round(new.price_before_gst * (1 + new.gst_percentage/100.0),2);
    new.discount_price := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists depot_product_price on public.products;
create trigger depot_product_price before insert or update of price_before_gst, gst_percentage, selling_price, discount_price
  on public.products for each row execute function public.depot_product_price();

-- Allocate numbers transactionally per April–March financial year. A failed order
-- rolls back the counter too. A second payment callback keeps the first number.
create table if not exists public.depot_invoice_counters(
  start_year integer primary key, last_number bigint not null
);
alter table public.depot_invoice_counters enable row level security;
revoke all on public.depot_invoice_counters from anon, authenticated;
create or replace function public.depot_issue_invoice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  yr integer := extract(year from (now() at time zone 'Asia/Kolkata') - interval '3 months');
  seq bigint;
begin
  if tg_op='UPDATE' and old.invoice_number is not null then
    new.invoice_number := old.invoice_number;
    new.invoice_date := old.invoice_date;
  elsif new.order_status <> 'cancelled' and
    ((tg_op='INSERT' and new.payment_method='cod') or
      (new.payment_status='paid' and (tg_op='INSERT' or old.payment_status is distinct from 'paid'))) then
    insert into public.depot_invoice_counters values(yr,1)
      on conflict (start_year) do update set last_number=public.depot_invoice_counters.last_number+1
      returning last_number into seq;
    new.invoice_number := format('WEB/%s/%s-%s',seq,right(yr::text,2),right((yr+1)::text,2));
    new.invoice_date := now();
  end if;
  return new;
end;
$$;
drop trigger if exists depot_issue_invoice on public.orders;
create trigger depot_issue_invoice before insert or update on public.orders
  for each row execute function public.depot_issue_invoice();

create or replace function public.create_doctor_order(
  p_items jsonb, p_payment_method text, p_shipping_address jsonb default '{}'::jsonb, p_notes text default ''
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  buyer uuid := auth.uid();
  request_key uuid := (p_shipping_address->>'requestId')::uuid;
  placed public.orders%rowtype;
  product public.products%rowtype;
  line record;
  price numeric;
  gross numeric := 0;
  net numeric := 0;
  taxable numeric;
  lines jsonb := '[]';
begin
  if not exists(select 1 from public.profiles where id=buyer and role='doctor' and is_active)
    then raise exception 'Please sign in with an active doctor account'; end if;
  if request_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(buyer::text || request_key::text,0));
    select * into placed from public.orders where user_id=buyer and request_id=request_key;
    if found then
      return jsonb_build_object('success',true,'order_id',placed.id,'order_number',placed.order_number,
        'total_price',placed.total_price,'invoice_number',placed.invoice_number);
    end if;
  end if;
  if p_payment_method is null or p_payment_method not in ('cod','razorpay') then raise exception 'Invalid payment method'; end if;
  if nullif(trim(p_shipping_address->>'street'),'') is null
    or nullif(trim(p_shipping_address->>'contactPhone'),'') is null then raise exception 'Clinic address and phone are required'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50
    then raise exception 'Choose between 1 and 50 products'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) item where item->>'product_id' is null
    or coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,3}$') then raise exception 'Invalid item or quantity'; end if;

  -- Lock in a consistent order, check the price displayed to the doctor, and
  -- snapshot each line before any subsequent catalog edit can affect the bill.
  for line in select (item->>'product_id')::uuid as id, sum((item->>'quantity')::int)::int as qty,
      min((item->>'expected_price')::numeric) as expected, min(position)::int as ordinal
    from jsonb_array_elements(p_items) with ordinality as entry(item,position)
    group by 1 order by 1
  loop
    select * into product from public.products where id=line.id for update;
    if not found or product.status <> 'active' or product.stock < line.qty or line.qty > 1000
      then raise exception 'Stock changed. Please review your cart.'; end if;
    if product.expiry_date < (now() at time zone 'Asia/Kolkata')::date then raise exception 'This batch has expired. Contact the depot.'; end if;
    price := case when product.discount_price > 0 and product.discount_price < product.selling_price
      then product.discount_price else product.selling_price end;
    if price <= 0 or price is distinct from round(price,2) or (line.expected is not null and price <> line.expected)
      then raise exception 'Price changed. Please review your cart.'; end if;
    if product.gst_percentage is null or product.gst_percentage not between 0 and 100
      then raise exception 'Contact the depot to confirm the GST rate.'; end if;
    taxable := coalesce(product.price_before_gst * line.qty, round(line.qty * price * 100 / (100 + product.gst_percentage),2));
    gross := gross + price * line.qty;
    net := net + taxable;
    lines := lines || jsonb_build_object('product_id',product.id,'name',product.name,'quantity',line.qty,
      'price',price,'image',product.images[1],'brand',product.brand,'hsn_code',product.hsn_code,
      'gst_percentage',product.gst_percentage,'batch_number',product.batch_number,'expiry_date',product.expiry_date,
      'unit',product.unit,'mrp',product.mrp,'line_number',line.ordinal,'taxable_amount',taxable);
    update public.products set stock=stock-line.qty,
      status=case when stock=line.qty then 'out_of_stock' else status end, updated_at=now() where id=line.id;
  end loop;

  insert into public.orders(user_id,request_id,order_number,total_price,subtotal,tax_amount,payment_method,shipping_address,notes)
    values(buyer,request_key,'ORD-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,14)),
      gross,net,gross-net,p_payment_method,p_shipping_address-'requestId',p_notes) returning * into placed;
  insert into public.order_items(order_id,product_id,name,quantity,price,image,brand,hsn_code,gst_percentage,
    batch_number,expiry_date,unit,mrp,line_number,taxable_amount)
    select placed.id,product_id,name,quantity,li.price,image,brand,hsn_code,gst_percentage,
      batch_number,expiry_date,unit,mrp,line_number,taxable_amount
    from jsonb_populate_recordset(null::public.order_items,lines) as li;
  return jsonb_build_object('success',true,'order_id',placed.id,'order_number',placed.order_number,
    'total_price',gross,'invoice_number',placed.invoice_number);
exception when raise_exception then
  return jsonb_build_object('success',false,'message',sqlerrm);
end;
$$;
revoke all on function public.create_doctor_order(jsonb,text,jsonb,text) from public,anon;
grant execute on function public.create_doctor_order(jsonb,text,jsonb,text) to authenticated;

-- Direct order edits are restricted to fulfilment. Cancellations go through
-- cancel_doctor_order, which restores quantities in the same transaction.
revoke insert,update,delete on public.orders, public.order_items from authenticated,anon;
grant update(order_status,updated_at) on public.orders to authenticated;
alter policy "Admins and shop owners can update orders" on public.orders to authenticated
  using (public.is_staff() and order_status not in ('cancelled','delivered'))
  with check (public.is_staff() and order_status <> 'cancelled' and (payment_method='cod' or payment_status='paid'));

commit;
