-- Run as a restricted server worker. No triggers on orders or payments.
with clock as (select now() as cutoff, (now() at time zone 'Asia/Kolkata')::date as today),
devices as (select d.*,p.role,c.* from public.ddd_push d join public.profiles p on p.id=d.owner_id cross join clock c where p.is_active)
select endpoint, subscription, cutoff::text, today::text,
case when role='shop_owner' then
 exists(select from public.orders where created_at>checked_at)
 or exists(select from public.depot_messages where sender_id=doctor_id and created_at>checked_at and read_at is null)
 or exists(select from public.product_requests where created_at>checked_at)
 or exists(select from public.products where status<>'inactive' and stock<5 and updated_at>checked_at)
 or (expiry_day is distinct from today and exists(select from public.products where stock>0 and status='active' and expiry_date between today and today+30))
when role='doctor' then
 exists(select from public.orders where user_id=owner_id and updated_at>checked_at)
 or exists(select from public.depot_messages where doctor_id=owner_id and sender_id<>doctor_id and created_at>checked_at and read_at is null)
 or exists(select from public.product_requests r left join public.products g on g.id=r.product_id
 where r.doctor_id=owner_id and r.status<>'closed' and (r.updated_at>checked_at or (g.updated_at>checked_at and g.status='active' and g.stock>=r.quantity)))
else false end as notify from devices;