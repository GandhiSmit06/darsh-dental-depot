-- Isolated local database only. Use psql -v ON_ERROR_STOP=1 after migrations.
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-0000-0000-000000000001','doc@example.invalid','{"role":"admin"}'),
 ('10000000-0000-0000-0000-000000000002','staff@example.invalid','{}');
update public.profiles set role='shop_owner' where email='staff@example.invalid';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
insert into public.products(id,name,description,category,price_before_gst,gst_percentage,stock)
values('20000000-0000-0000-0000-000000000001','Test','Test','Test',123.45,5,3);
insert into public.site_content(key,value) values('qa','ok');
set local role anon;
do $$begin
 assert (select count(*) from public.profiles)=0;
 assert (select count(*) from public.site_content where key='qa')=1;
 assert (select selling_price from public.products where name='Test')=129.62;
end$$;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
do $$
declare
 lines jsonb := '[{"product_id":"20000000-0000-0000-0000-000000000001","quantity":3,"expected_price":129.62}]';
 addr jsonb := '{"street":"Test street","city":"Vadodara","state":"Gujarat","pincode":"390001","contactName":"Test","contactPhone":"9999999999","requestId":"90000000-0000-0000-0000-000000000001"}';
 result jsonb;
begin
 assert (select count(*) from public.profiles)=1;
 assert (select role from public.profiles)='doctor';
 begin
 update public.profiles set role='admin';
 raise check_violation;
 exception when raise_exception or insufficient_privilege then null; end;
 update public.products set stock=5;
 assert not found;
 begin
 insert into public.orders(user_id,total_price) values(auth.uid(),1);
 raise check_violation;
 exception when insufficient_privilege then null; end;
 assert not (public.create_doctor_order(jsonb_set(lines,'{0,expected_price}','1'),'cod',addr)->>'success')::boolean;
 result:=public.create_doctor_order(lines,'cod',addr);
 assert (result->>'success')::boolean, result::text;
 assert result->>'invoice_number' like 'WEB/1/%';
 assert result=public.create_doctor_order(lines,'cod',addr);
 assert (select stock from public.products where name='Test')=0;
 assert (select taxable_amount from public.order_items)=370.35;
 assert (select total_price from public.orders)=388.86;
 assert (select tax_amount from public.orders)=18.51;
 assert not (public.create_doctor_order(lines,'cod',addr-'requestId')->>'success')::boolean;
 perform public.cancel_doctor_order((result->>'order_id')::uuid);
 perform public.cancel_doctor_order((result->>'order_id')::uuid);
 assert not (public.create_doctor_order(lines,'cod',jsonb_set(addr,'{requestId}','"90000000-0000-0000-0000-000000000002"')||'{"gstin":"INVALID"}'::jsonb)->>'success')::boolean;
 assert (select stock from public.products where name='Test')=3;
 result:=public.create_doctor_order(jsonb_set(lines,'{0,quantity}','2'),'razorpay',addr-'requestId');
 assert result->>'invoice_number' is null;
end$$;
reset role;
update public.orders set payment_status='paid' where payment_method='razorpay';
do $$begin
 assert (select invoice_number from public.orders where payment_method='razorpay') like 'WEB/2/%';
end$$;
set local role authenticated;
do $$
declare oid uuid;
begin
  select (public.create_doctor_order('[{"product_id":"20000000-0000-0000-0000-000000000001","quantity":1}]','cod',
  '{"street":"Example","contactPhone":"9999999999","city":"Vadodara","state":"Gujarat","contactName":"Doc","pincode":"390001","requestId":"90000000-0000-0000-0000-000000000003"}')->>'order_id')::uuid into oid;
  begin
    perform public.record_cod_collection(oid,129.62);
    raise check_violation;
  exception when raise_exception then null; end;
  perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
  assert not public.record_cod_collection(oid,129.62);
  update public.orders set order_status='delivered' where id=oid;
  assert not public.record_cod_collection(oid,50);
  assert public.record_cod_collection(oid,129.62);
  assert not public.record_cod_collection(oid,129.62);
  assert (select cod_collected_by=auth.uid() and payment_status='paid' and invoice_number like 'WEB/3/%' from public.orders where id=oid);
end$$;
rollback;