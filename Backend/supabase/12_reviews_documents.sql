-- Only authenticated doctors with a paid and delivered order can write one review per product.
create unique index depot_unique_review on public.reviews(product_id,user_id);
create index depot_review_author on public.reviews(user_id);
alter table public.reviews enable row level security;
revoke all on public.reviews from public,anon,authenticated;
grant select(id,product_id,rating,comment,created_at) on public.reviews to authenticated;
grant insert(product_id,user_id,rating,comment) on public.reviews to authenticated;
create policy depot_verified_review on public.reviews as restrictive for insert to authenticated
with check (user_id=(select auth.uid()) and public.depot_access(user_id)
 and coalesce(length(comment),0)<=400 and exists(
 select from public.orders o join public.order_items i on i.order_id=o.id
 where o.user_id=(select auth.uid()) and o.order_status='delivered' and o.payment_status='paid'
 and i.product_id=reviews.product_id
 ));
alter table public.depot_messages drop constraint depot_messages_check,
 add constraint depot_messages_check check (
 (kind='text' and length(trim(body)) between 1 and 2000) or
 (kind in ('image','audio','pdf') and body=doctor_id::text||'/'||sender_id::text||'/'||id::text||'/'||kind));
update storage.buckets set allowed_mime_types=array_append(allowed_mime_types,'application/pdf') where id='depot-chat';
create policy chat_document_upload on storage.objects for insert to authenticated with check(
 bucket_id='depot-chat' and case when name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}/[0-9a-f-]{36}/pdf$'
 then public.depot_access(split_part(name,'/',1)::uuid) and split_part(name,'/',2)=(select auth.uid())::text else false end);
alter policy chat_download on storage.objects using(
 bucket_id='depot-chat' and exists(select from public.depot_messages m where m.kind in ('image','audio','pdf') and m.body=name));
create index depot_documents on public.depot_messages(body) where kind='pdf';