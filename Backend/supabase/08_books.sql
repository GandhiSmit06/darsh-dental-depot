-- Apply after 07_product_costs.sql. All ledger objects are private to staff.
begin;
create table if not exists public.book_vouchers(
 id uuid primary key, number text not null unique, day date not null,
 kind text not null check(kind in ('sale','purchase','receipt','payment','expense','income','capital','drawing','deposit','withdrawal','sale_return','purchase_return')),
 party text not null, reference text not null, address text not null, gstin text not null,
 method text not null check(method in ('cash','bank','upi','credit')),
 net numeric(16,2) not null check(net>0), tax numeric(16,2) not null check(tax>=0),
 total numeric(16,2) not null check(total=net+tax),
 cost numeric(16,2) check(cost>=0), lines jsonb not null, note text not null,
 parent uuid references public.book_vouchers(id), created_by uuid not null, created_at timestamptz not null default now()
);
create index if not exists books_day on public.book_vouchers(day desc,created_at desc);
create index if not exists books_parent on public.book_vouchers(parent);
create unique index if not exists books_supplier_bill on public.book_vouchers
 (lower(party),lower(reference),(extract(year from day-interval '3 months'))) where kind='purchase';
create unique index if not exists books_one_return on public.book_vouchers(parent) where kind in ('sale_return','purchase_return');
create table if not exists public.book_numbers(yr int, prefix text, n int not null,primary key(yr,prefix));
create table if not exists public.book_web_costs(
 item_id uuid primary key references public.order_items(id) on delete cascade,cost numeric(14,2)
);
create table if not exists public.book_stock(
 id bigint generated always as identity primary key, product_id uuid not null, name text not null, sku text,
 before_qty integer not null, after_qty integer not null, source text not null, actor uuid,
 created_at timestamptz not null default now()
);
create index if not exists books_stock_day on public.book_stock(created_at desc);
do $$
declare t text;
begin
 foreach t in array array['book_vouchers','book_stock','book_web_costs','book_numbers'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  if t<>'book_numbers' then
   execute format('grant select on public.%I to authenticated',t);
   execute format('drop policy if exists books_staff on public.%I',t);
   execute format('create policy books_staff on public.%I for select to authenticated using ((select public.is_staff()))',t);
  end if;
 end loop;
end;$$;

create or replace function public.books_capture() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='order_items' then
   insert into public.book_web_costs values(new.id,(select nullif(cost,0) from public.product_costs where product_id=new.product_id));
 elsif tg_op='DELETE' then
   insert into public.book_stock(product_id,name,sku,before_qty,after_qty,source,actor)
     values(old.id,old.name,old.sku,old.stock,0,'Product deleted',auth.uid());
 elsif tg_op='INSERT' or new.stock is distinct from old.stock then
   insert into public.book_stock(product_id,name,sku,before_qty,after_qty,source,actor)
     values(new.id,new.name,new.sku,coalesce(old.stock,0),new.stock,
       coalesce(nullif(current_setting('depot.voucher',true),''),case when tg_op='INSERT' then 'Opening quantity' else 'Web order or stock edit' end),auth.uid());
 end if;
 return null;
end;$$;
revoke all on function public.books_capture() from public,anon,authenticated;
drop trigger if exists books_stock_change on public.products;
create trigger books_stock_change after insert or update of stock or delete on public.products for each row execute function public.books_capture();
drop trigger if exists books_web_cost on public.order_items;
create trigger books_web_cost after insert on public.order_items for each row execute function public.books_capture();

create or replace view public.book_web with (security_invoker=true) as
select o.id,o.invoice_number as number,(o.invoice_date at time zone 'Asia/Kolkata')::date as day,
 coalesce(nullif(o.shipping_address->>'clinicName',''),o.shipping_address->>'contactName',o.order_number) as party,
 o.order_number as reference,o.total_price as total,o.tax_amount as tax,o.total_price-o.tax_amount as net,
 case when o.payment_status='paid' then (coalesce(o.cod_collected_at,o.invoice_date) at time zone 'Asia/Kolkata')::date end as paid_day,
 case when o.payment_method='cod' and o.shipping_address->>'collection'='upi' then 'upi'
      when o.payment_method='cod' then 'cash' else 'bank' end as method,
 case when count(c.cost)=count(i.id) then sum(c.cost*i.quantity) end as cost
from public.orders o left join public.order_items i on i.order_id=o.id left join public.book_web_costs c on c.item_id=i.id
where (select public.is_staff()) and o.invoice_number is not null and o.order_status<>'cancelled' and o.payment_status<>'refunded'
group by o.id;
revoke all on public.book_web from public,anon,authenticated;
grant select on public.book_web to authenticated;

create or replace function public.book_post(p jsonb) returns public.book_vouchers
language plpgsql security definer set search_path='' as $$
declare
 v public.book_vouchers; orig public.book_vouchers; prod public.products;
 l jsonb; raw jsonb; qty int; delta int; rate numeric(14,2); gst numeric(6,2); base numeric(16,2); gross numeric(16,2);
 unit_cost numeric(14,2); new_cost numeric(14,2); yr int; prefix text; seq int; paid numeric;
begin
 if not coalesce(public.is_staff(),false) or auth.uid() is null then raise exception 'Staff only'; end if;
 v.id:=(p->>'id')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(v.id::text,77));
 select * into orig from public.book_vouchers where id=v.id;
 if found then return orig; end if;
 v.created_by:=auth.uid(); v.created_at:=now(); v.kind:=p->>'kind'; v.day:=(p->>'day')::date;
 if v.day is null or v.day>(now() at time zone 'Asia/Kolkata')::date or v.day<date '2000-04-01' then raise exception 'Use a valid date through today'; end if;
 v.parent:=nullif(p->>'parent','')::uuid;
 v.party:=trim(coalesce(p->>'party','')); v.reference:=trim(coalesce(p->>'reference',''));
 v.address:=trim(coalesce(p->>'address',''));v.gstin:=upper(trim(coalesce(p->>'gstin','')));
 v.method:=p->>'method';v.note:=trim(coalesce(p->>'note',''));v.lines:='[]';v.tax:=0;v.net:=0;v.total:=0;v.cost:=0;
 if length(v.party)>150 or length(v.reference)>90 or length(v.note)>500 or length(v.address)>500 then raise exception 'Text too long';end if;
 if v.gstin<>'' and v.gstin!~'^24[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$' then raise exception 'Check Gujarat GSTIN';end if;
 if v.kind in ('receipt','payment','sale_return','purchase_return') then
   select * into orig from public.book_vouchers where id=v.parent for update;
   if not found or orig.day>v.day or orig.kind<>(case when v.kind in ('receipt','sale_return') then 'sale' else 'purchase' end)
    then raise exception 'Choose a matching earlier bill';end if;
   if exists(select 1 from public.book_vouchers where parent=v.parent and kind in ('sale_return','purchase_return')) then raise exception 'Already returned';end if;
   select coalesce(sum(total),0) into paid from public.book_vouchers where parent=v.parent;
   v.party:=orig.party;v.address:=orig.address;v.gstin:=orig.gstin;
   if v.kind in ('payment','receipt') then
    if orig.method<>'credit' or v.method='credit' or (p->>'amount')::numeric>orig.total-paid then raise exception 'Payment exceeds outstanding balance';end if;
   else
    if paid>0 then raise exception 'This bill already has settlements. Reconcile it separately.';end if;
    v.method:=orig.method;v.reference:=orig.number;
   end if;
 elsif v.parent is not null then raise exception 'Unexpected linked bill';
 end if;
 if v.party='' then raise exception 'Enter a party or category';end if;
 if v.kind='purchase' and v.reference='' then raise exception 'Enter supplier invoice number';end if;
 if v.kind='sale' and v.address='' then raise exception 'Enter clinic address';end if;
 if v.kind in ('deposit','withdrawal') then v.method:='cash';end if;
 yr:=extract(year from v.day-interval '3 months');
 prefix:=case v.kind when 'sale' then 'POS' when 'purchase' then 'PUR' when 'sale_return' then 'CRN' when 'purchase_return' then 'DBN' else 'VCH' end;
 insert into public.book_numbers values(yr,prefix,1) on conflict on constraint book_numbers_pkey do update set n=public.book_numbers.n+1 returning n into seq;
 v.number:=format('%s/%s/%s-%s',prefix,seq,right(yr::text,2),right((yr+1)::text,2));
 if length(v.number)>16 then raise exception 'Series full';end if;
 perform set_config('depot.voucher',v.number,true);
 if v.kind in ('sale','purchase','sale_return','purchase_return') then
   raw:=case when v.parent is null then p->'lines' else orig.lines end;
   if coalesce(jsonb_array_length(raw),0) not between 1 and 100 or
      (select count(distinct (x->>'productId')::uuid) from jsonb_array_elements(raw) x)<>jsonb_array_length(raw) then raise exception 'Choose 1–100 distinct products';end if;
   for l in select value from jsonb_array_elements(raw) order by (value->>'productId')::uuid loop
    select * into prod from public.products where id=(l->>'productId')::uuid for update;
    if not found then raise exception 'Product no longer available';end if;
    qty:=(l->>'quantity')::int; rate:=(l->>'rate')::numeric;
    if qty is null or qty not between 1 and 1000000 or rate is null or rate<=0 or rate>999999999 then raise exception 'Invalid quantity or unit price';end if;
    if v.kind='sale' and (prod.status='inactive' or prod.expiry_date<(now() at time zone 'Asia/Kolkata')::date or coalesce(trim(prod.hsn_code),'')='') then
      raise exception 'Check availability, expiry and HSN for %',prod.name;end if;
    gst:=case when v.parent is null then prod.gst_percentage else (l->>'gstRate')::numeric end;
    if gst is null or gst not between 0 and 100 then raise exception 'Check GST rate';end if;
    if v.kind in ('sale','sale_return') then
     gross:=qty*rate;base:=round(gross*100/(100+gst),2);
    else
     base:=qty*rate;gross:=base+round(base*gst/100,2);
    end if;
    delta:=case when v.kind in ('sale','purchase_return') then -qty else qty end;
    if prod.stock+delta<0 then raise exception 'Only % available for %',prod.stock,prod.name;end if;
    select nullif(cost,0) into unit_cost from public.product_costs where product_id=prod.id;
    new_cost:=null;
    if v.kind='purchase' then
      if prod.stock>0 and unit_cost is null then raise exception 'Set opening purchase cost for % in Products first',prod.name;end if;
      new_cost:=round((coalesce(unit_cost,0)*prod.stock+base)/(prod.stock+qty),2);
      unit_cost:=rate;
    elsif v.kind='sale' then
      if unit_cost is null then raise exception 'Set purchase cost for % in Products first',prod.name;end if;
    else
      if prod.stock+delta>0 then
        if prod.stock>0 and unit_cost is null then raise exception 'Missing stock cost';end if;
        new_cost:=round((coalesce(unit_cost,0)*prod.stock+delta*(l->>'unitCost')::numeric)/(prod.stock+delta),2);
        if new_cost<=0 then raise exception 'Return needs manual cost reconciliation';end if;
      end if;
      unit_cost:=(l->>'unitCost')::numeric;
    end if;
    if new_cost is not null then
      insert into public.product_costs values(prod.id,new_cost) on conflict(product_id) do update set cost=excluded.cost;
    end if;
    update public.products set stock=stock+delta,updated_at=now(),status=case when status='inactive' then status when stock+delta=0 then 'out_of_stock' else 'active' end where id=prod.id;
    v.net:=v.net+base;v.total:=v.total+gross;v.cost:=v.cost+unit_cost*qty;
    v.lines:=v.lines||jsonb_build_array(case when v.parent is not null then l else jsonb_build_object(
     'productId',prod.id,'name',prod.name,'sku',prod.sku,'hsn',prod.hsn_code,'unit',prod.unit,'batch',prod.batch_number,
     'rate',rate,'quantity',qty,'gstRate',gst,'taxableAmount',base,'price',rate,'unitCost',unit_cost,'gross',gross) end);
   end loop;
   v.tax:=v.total-v.net;
   if v.parent is null and ((p->>'expected')::numeric is distinct from v.total or (p->>'expectedNet')::numeric is distinct from v.net)
    then raise exception 'Price or tax changed. Refresh and review the bill.';end if;
 else
   if v.method='credit' then raise exception 'Choose a payment account';end if;
   v.net:=(p->>'amount')::numeric;v.total:=v.net;
   if v.net is null or v.net<=0 or v.net>999999999 or v.net<>(p->>'amount')::numeric then raise exception 'Enter a positive amount with up to two decimals';end if;
 end if;
 perform set_config('depot.voucher','',true);
 insert into public.book_vouchers select v.*;
 return v;
end;$$;
revoke all on function public.book_post(jsonb) from public,anon,authenticated;
grant execute on function public.book_post(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
