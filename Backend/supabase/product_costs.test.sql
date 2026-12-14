-- Run only on a test database. Every test row rolls back.
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-0000-0000-000000000001','doc@example.invalid','{}'),
 ('10000000-0000-0000-0000-000000000002','staff@example.invalid','{}');
update public.profiles set role='shop_owner' where email='staff@example.invalid';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
insert into public.products(id,name,description,category,cost_input,price_before_gst,gst_percentage,stock)
values('20000000-0000-0000-0000-000000000001','Test','Test','Test',850,1000,5,3);
set constraints all immediate;
do $$begin
 assert (select cost=850 from public.product_costs where product_id='20000000-0000-0000-0000-000000000001');
 assert (select selling_price=1050 from public.products where id='20000000-0000-0000-0000-000000000001');
end$$;
update public.products set cost_input=875, price_before_gst=null, selling_price=999.99,discount_price=null
where id='20000000-0000-0000-0000-000000000001';
do $$begin
 assert (select cost=875 from public.product_costs where product_id='20000000-0000-0000-0000-000000000001');
end$$;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
do $$begin
 assert not exists(select from public.product_costs);
 assert not has_table_privilege('anon','public.product_costs','select');
 assert (select cost_input is null and purchase_price=0 and selling_price=999.99 from public.products where id='20000000-0000-0000-0000-000000000001');
end$$;
do $$
declare result jsonb;
begin
 result:=public.create_doctor_order(
  '[{"product_id":"20000000-0000-0000-0000-000000000001","quantity":3,"expected_price":999.99}]',
  'cod',
  '{"street":"Test street","city":"Vadodara","state":"Gujarat","pincode":"390001","contactName":"Test","contactPhone":"9999999999","requestId":"90000000-0000-0000-0000-000000000001"}');
 assert (result->>'success')::boolean,result::text;
 assert (select total_price=2999.97 and tax_amount=142.86 from public.orders where id=(result->>'order_id')::uuid);
 assert (select taxable_amount=2857.11 from public.order_items where order_id=(result->>'order_id')::uuid);
end$$;
rollback;
