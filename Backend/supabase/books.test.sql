-- Isolated QA only. All fixtures roll back.
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-0000-0000-000000000001','doc@example.invalid','{}'),
 ('10000000-0000-0000-0000-000000000002','staff@example.invalid','{}');
update public.profiles set role='shop_owner' where email='staff@example.invalid';
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
insert into public.products(id,name,description,category,cost_input,price_before_gst,gst_percentage,stock,hsn_code)
values('20000000-0000-0000-0000-000000000001','Test','Test','Test',80,100,5,3,'30064000');
do $$
declare
 id1 uuid:='20000000-0000-0000-0000-000000000001';
 req jsonb:=jsonb_build_object('kind','purchase','id',gen_random_uuid(),'day','2025-03-31','party','Supplier','reference','S1','method','credit','expected',315,'expectedNet',300,'lines',jsonb_build_array(jsonb_build_object('productId',id1,'quantity',3,'rate',100)));
 bill public.book_vouchers; s public.book_vouchers; bad boolean;
begin
 bill:=public.book_post(req);
 assert bill.number='PUR/1/24-25';
 assert (public.book_post(req)).id=bill.id;
 bad:=false;
 begin perform public.book_post(req||jsonb_build_object('id',gen_random_uuid()));exception when unique_violation then bad:=true; end;
 assert bad;
 assert (select stock=6 from public.products where id=id1);
 assert (select cost=90 from public.product_costs where product_id=id1);
 req:=req||jsonb_build_object('id',gen_random_uuid(),'kind','sale','day','2025-04-01','address','Vadodara','expected',210,'expectedNet',200,'lines',jsonb_build_array(jsonb_build_object('productId',id1,'quantity',2,'rate',105)));
 bad:=false;
 begin perform public.book_post(jsonb_set(req,'{lines,0,quantity}','10'));exception when others then bad:=sqlerrm like 'Only %';end;
 assert bad;
 bad:=false;
 begin perform public.book_post(req||'{"expected":209}');exception when others then bad:=sqlerrm like 'Price%';end;
 assert bad;
 s:=public.book_post(req);
 assert s.number='POS/1/25-26' and s.cost=180 and s.tax=10;
 assert (select stock=4 from public.products where id=id1);
 perform public.book_post(jsonb_build_object('kind','receipt','parent',s.id,'method','cash','amount',100,'day','2025-04-02','id',gen_random_uuid()));
 bad:=false;
 begin perform public.book_post(jsonb_build_object('kind','receipt','parent',s.id,'method','upi','amount',111,'day','2025-04-02','id',gen_random_uuid()));exception when others then bad:=sqlerrm like 'Payment exceeds%';end;
 assert bad;
 perform public.book_post(jsonb_build_object('kind','purchase_return','parent',bill.id,'day','2025-04-03','id',gen_random_uuid()));
 assert (select stock=1 from public.products where id=id1);
 assert (select count(*)=4 from public.book_stock where product_id=id1);
end$$;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
do $$declare denied boolean:=false;result jsonb;begin
 assert not exists(select from public.book_vouchers);
 assert not exists(select from public.book_stock);
 begin perform public.book_post('{}');exception when others then denied:=sqlerrm='Staff only';end;
 assert denied;
 result:=public.create_doctor_order('[{"product_id":"20000000-0000-0000-0000-000000000001","quantity":1,"expected_price":105}]','cod',
 '{"street":"Test street","city":"Vadodara","state":"Gujarat","pincode":"390001","contactName":"Test","contactPhone":"9999999999","requestId":"90000000-0000-0000-0000-000000000001"}');
 assert (result->>'success')::boolean, result::text;
 assert not exists(select from public.book_web);
 assert not exists(select from public.book_web_costs);
end$$;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
do $$begin
 assert exists(select from public.book_web where cost=60 and net=100);
 assert (select stock=0 from public.products where name='Test');
end$$;
rollback;
