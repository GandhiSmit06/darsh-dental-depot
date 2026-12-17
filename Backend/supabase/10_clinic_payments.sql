-- Order totals and inventory still come from create_doctor_order.
-- Client-supplied delivery preferences cannot approve credit or settle a bill.
create table public.depot_payee (
  singleton boolean primary key default true check(singleton),
  vpa text not null, payee text not null, changed_by uuid not null, changed_at timestamptz default now()
);
alter table public.depot_payee enable row level security;
revoke all on public.depot_payee from public,anon,authenticated;
create function public.depot_upi(p_vpa text default null,p_name text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 if p_vpa is not null then
   if not exists(select 1 from public.profiles where id=auth.uid() and role='shop_owner' and is_active)
     then raise exception 'Owner access required'; end if;
   if p_vpa !~ '^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,64}$' or coalesce(length(trim(p_name)),0) not between 2 and 80 then
     raise exception 'Check the merchant UPI ID and name';
   end if;
   insert into public.depot_payee(vpa,payee,changed_by) values(lower(p_vpa),trim(p_name),auth.uid())
   on conflict(singleton) do update set vpa=excluded.vpa,payee=excluded.payee,changed_by=auth.uid(),changed_at=now();
 end if;
 return (select jsonb_build_object('vpa',vpa,'name',payee) from public.depot_payee);
end $$;
revoke all on function public.depot_upi(text,text) from public,anon;
grant execute on function public.depot_upi(text,text) to authenticated;

alter table public.orders
 add column pay_plan text check(pay_plan in ('direct','later')),
 add column credit_by uuid, add column credit_at timestamptz,
 add column due_at timestamptz, add column upi_ref text,
 add column review_state text check(review_state in ('submitted','rejected','verified')),
 add column review_at timestamptz;
create unique index depot_unique_utr on public.orders(upi_ref) where review_state in ('submitted','verified');
create unique index depot_one_credit on public.orders(user_id) where pay_plan='later' and payment_status='pending' and order_status<>'cancelled';
create table public.depot_payment_log (
 id bigint generated always as identity primary key, order_id uuid not null, actor uuid not null,
 action text not null, reference text, amount numeric not null, recorded_at timestamptz default now()
);
alter table public.depot_payment_log enable row level security;
revoke all on public.depot_payment_log from public,anon,authenticated;
create function public.depot_payment_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   if new.payment_method='cod' then new.pay_plan:=new.shipping_address->>'plan'; end if;
   if new.pay_plan='direct' and not exists(select 1 from public.depot_payee) then raise exception 'UPI is unavailable. Choose payment on delivery.'; end if;
   if new.pay_plan='later' and exists(select 1 from public.orders where user_id=new.user_id and pay_plan='later' and payment_status='pending' and order_status<>'cancelled')
     then raise exception 'Please settle your existing Pay Later order first.'; end if;
   return new;
 end if;
 if old.pay_plan is null then return new; end if;
 if old.order_status='cancelled' and new.order_status<>'cancelled' then raise exception 'Order already cancelled.'; end if;
 if new.order_status='cancelled' and (old.review_state='submitted' or old.payment_status='paid' or old.order_status='delivered') then
   raise exception 'Resolve this payment before cancellation.';
 end if;
 if new.order_status in ('shipped','delivered') and new.order_status<>old.order_status then
   if old.pay_plan='direct' and old.payment_status<>'paid' then raise exception 'Verify UPI payment before dispatch.'; end if;
   if old.pay_plan='later' and old.credit_at is null then raise exception 'Approve Pay Later before dispatch.'; end if;
   if new.order_status='delivered' and old.pay_plan='later' then new.due_at:=now()+interval '96 hours'; end if;
 end if;
 if old.order_status='delivered' and new.order_status<>old.order_status then raise exception 'Delivery already completed.'; end if;
 if old.payment_status='pending' and new.payment_status='paid' and new.review_state is distinct from 'verified' then
    raise exception 'Use the payment review on this order.';
 end if;
 return new;
end $$;
revoke all on function public.depot_payment_guard() from public,anon,authenticated;
create trigger depot_payment_guard before insert or update on public.orders for each row execute function public.depot_payment_guard();

create function public.depot_payment_action(p_id uuid,p_action text,p_amount numeric,p_ref text default null)
returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; actor uuid:=auth.uid();
begin
 select * into o from public.orders where id=p_id for update;
 if actor is null or o.pay_plan is null or o.payment_status<>'pending' or o.order_status='cancelled'
    or o.total_price is distinct from p_amount or o.payment_method<>'cod' or o.invoice_number is null
    then raise exception 'Order unavailable or changed. Refresh orders.'; end if;
 if p_action='submit' then
    if o.user_id is distinct from actor or coalesce(p_ref,'') !~ '^[0-9]{12}$' or o.review_state='submitted'
       or (o.pay_plan='later' and o.due_at is null) or not exists(select 1 from public.depot_payee)
       then raise exception 'Check the order and 12-digit UPI reference.'; end if;
    update public.orders set upi_ref=p_ref,review_state='submitted',review_at=now(),updated_at=now() where id=p_id;
 else
   if not exists(select 1 from public.profiles where id=actor and role='shop_owner' and is_active) or actor=o.user_id then raise exception 'Staff access required'; end if;
   if p_action='approve' and o.pay_plan='later' and o.credit_at is null then
     update public.orders set credit_at=now(),credit_by=actor,updated_at=now() where id=p_id;
   elsif p_action='reject' and o.review_state='submitted' and o.upi_ref=p_ref then
     update public.orders set review_state='rejected',review_at=now(),updated_at=now() where id=p_id;
   elsif (p_action='verify' and o.review_state='submitted' and o.upi_ref=p_ref)
       or (p_action='cash' and o.pay_plan='later' and o.order_status='delivered' and o.review_state is distinct from 'submitted' and p_ref is null) then
     update public.orders set payment_status='paid',cod_collected_at=now(),cod_collected_by=actor,
       review_state='verified',review_at=now(),upi_ref=p_ref,updated_at=now(),
       shipping_address=shipping_address||jsonb_build_object('collection',case when p_action='cash' then 'cash' else 'upi' end)
       where id=p_id;
   else raise exception 'Payment changed. Refresh and review again.'; end if;
 end if;
 insert into public.depot_payment_log(order_id,actor,action,reference,amount) values(p_id,actor,p_action,p_ref,o.total_price);
exception when unique_violation then raise exception 'This UPI reference is already in use. Contact the depot.';
end $$;
revoke all on function public.depot_payment_action(uuid,text,numeric,text) from public,anon;
grant execute on function public.depot_payment_action(uuid,text,numeric,text) to authenticated;
