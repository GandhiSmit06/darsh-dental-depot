-- Isolated seeded QA database only. Requires two doctors and a delivered paid order.
begin;
do $$declare d uuid;p uuid; begin
select o.user_id,i.product_id into d,p from public.orders o join public.order_items i on i.order_id=o.id where o.order_status='delivered' and o.payment_status='paid' and i.product_id is not null limit 1;
perform set_config('request.jwt.claim.sub',d::text,true);
set local role authenticated;
insert into public.reviews(user_id,product_id,rating)values(d,p,4);
begin insert into public.reviews(user_id,product_id,rating)values(d,gen_random_uuid(),4);raise exception 'unauthorized';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$declare d uuid; staff uuid; other uuid; code text; o uuid; begin
select id into d from public.profiles where role='doctor' and is_active and id not in(select user_id from public.orders where pay_plan='later' and payment_status='pending' and user_id is not null) limit 1;
select id into staff from public.profiles where role='shop_owner' and is_active limit 1;
select id into other from public.profiles where role='doctor' and is_active and id<>d limit 1;
perform set_config('request.jwt.claim.sub',staff::text,true);
set local role authenticated;
insert into public.clinic_terms values(d,7,100);
perform set_config('request.jwt.claim.sub',other::text,true);
if exists(select from public.clinic_terms where doctor_id=d) then raise exception 'exposed';end if;
perform set_config('request.jwt.claim.sub',d::text,true);
update public.clinic_terms set ceiling=200 where doctor_id=d;
if found then raise exception 'self edit';end if;
reset role;
begin
insert into public.orders(user_id,order_number,total_price,shipping_address,payment_method) values(d,'CHECK-'||gen_random_uuid(),105,'{"plan":"later"}','cod');
raise exception 'limit bypass';exception when others then if sqlerrm not like 'Above clinic%' then raise;end if;end;
insert into public.orders(user_id,order_number,total_price,shipping_address,payment_method) values(d,'CHECK-'||gen_random_uuid(),99,'{"plan":"later"}','cod') returning id into o;
update public.orders set credit_at=now(),credit_by=staff where id=o;
update public.orders set order_status='delivered' where id=o;
if not exists(select from public.orders where id=o and due_at=now()+interval '7 days') then raise exception 'due';end if;
insert into public.orders(user_id,order_number,total_price,order_status,payment_method) values(d,'CHECK-'||gen_random_uuid(),10,'shipped','cod') returning id into o;
set local role authenticated;
begin insert into public.depot_runs(order_id,rider,planned,stop_number)values(o,'QA',current_date,1);raise exception 'doctor assignment';exception when insufficient_privilege then null;end;
code:=public.depot_handoff(o,null);
if length(code)<>6 then raise exception 'invalid code';end if;
perform set_config('request.jwt.claim.sub',staff::text,true);
insert into public.depot_runs(order_id,rider,planned,stop_number)values(o,'QA',current_date,1);
if public.depot_handoff(o,'bad')<>'incorrect' or public.depot_handoff(o,code)<>'verified' then raise exception 'handoff';end if;
end $$;
rollback;
