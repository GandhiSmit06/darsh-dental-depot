create table public.product_requests (
 id uuid primary key default gen_random_uuid(),
 doctor_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 item text not null check(length(btrim(item)) between 2 and 160),
 quantity int not null check(quantity between 1 and 1000),
 details text not null default '' check(length(details)<=500),
 photo text check(photo=doctor_id::text||'/'||id::text||'.jpg'),
 status text not null default 'pending' check(status in ('pending','checking','available','unavailable','closed')),
 product_id uuid references public.products(id) on delete set null,
 reply text not null default '' check(length(reply)<=500),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
create unique index one_live_request on public.product_requests(doctor_id,lower(btrim(item))) where status in ('pending','checking');
create index request_doctor on public.product_requests(doctor_id,updated_at desc);
create index request_status on public.product_requests(status,updated_at desc);
create index request_match on public.product_requests(product_id);
alter table public.product_requests enable row level security;
revoke all on public.product_requests from public,anon,authenticated;
grant select,insert(id,item,quantity,details,photo),update(status,product_id,reply) on public.product_requests to authenticated;
create policy request_read on public.product_requests for select to authenticated using(public.depot_access(doctor_id));
create policy request_create on public.product_requests for insert to authenticated with check(doctor_id=(select auth.uid()) and public.depot_access(doctor_id) and exists(select from public.profiles where id=(select auth.uid()) and role='doctor'));
create policy request_update on public.product_requests for update to authenticated using(public.depot_access(doctor_id) and status<>'closed') with check(public.depot_access(doctor_id));
create function depot_internal.check_request() returns trigger language plpgsql set search_path='' as $$
begin
 if pg_trigger_depth()>1 and new.product_id is null and old.product_id is not null then
   if new.status='closed' then return new; end if;
   new.status:='unavailable';new.reply:='This product has left the catalogue.';
 elsif old.doctor_id=auth.uid() then
   if new.status<>'closed' or new.reply<>old.reply or new.product_id is distinct from old.product_id then raise exception 'Only closing a request is allowed';end if;
 elsif not exists(select from public.profiles where id=auth.uid() and role='shop_owner' and is_active)
   or new.status not in ('checking','available','unavailable') then raise exception 'Owner response required';
 elsif new.status='available' then
   if not exists(select from public.products where id=new.product_id and stock>=new.quantity and status='active' and (expiry_date is null or expiry_date>=(now() at time zone 'Asia/Kolkata')::date)) then raise exception 'Check product availability';end if;
 elsif new.product_id is not null then raise exception 'Unexpected match';
 end if;
 new.updated_at:=clock_timestamp();
 return new;
end $$;
create trigger request_check before update on public.product_requests for each row execute function depot_internal.check_request();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('request-images','request-images',false,2097152,array['image/jpeg']);
create policy request_upload on storage.objects for insert to authenticated with check(bucket_id='request-images' and name ~ ('^'||(select auth.uid())::text||'/[a-f0-9-]{36}[.]jpg$') and exists(select from public.profiles where id=(select auth.uid()) and is_active and role='doctor'));
create policy request_view on storage.objects for select to authenticated using(bucket_id='request-images' and (owner_id=(select auth.uid())::text or exists(select from public.product_requests r where r.photo=name)));
create policy request_cleanup on storage.objects for delete to authenticated using(bucket_id='request-images' and owner_id=(select auth.uid())::text and not exists(select from public.product_requests r where r.photo=name));
