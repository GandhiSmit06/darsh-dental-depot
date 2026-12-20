-- Optional, NOT part of website deployment. Run once only after review.
begin;
create table public.ddd_saved(
 id bigint generated always as identity primary key,
 owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('cart','wishlist','lists')),
 items jsonb not null check(jsonb_typeof(items)='array' and octet_length(items::text)<=131072),
 created_at timestamptz not null default now()
);
create index on public.ddd_saved(owner_id,kind,id desc);
create table public.ddd_push(
 owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 endpoint text primary key check(length(endpoint)<=1800 and endpoint ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9.-]*[.]notify[.]windows[.]com|web[.]push[.]apple[.]com)/'),
 subscription jsonb not null check(octet_length(subscription::text)<4096 and subscription ? 'endpoint' and subscription->>'endpoint'=endpoint and subscription->'keys' ?& array['p256dh','auth']),
 checked_at timestamptz not null default now(),
 expiry_day date
);
alter table public.ddd_saved enable row level security;
alter table public.ddd_push enable row level security;
revoke all on public.ddd_saved,public.ddd_push from anon,authenticated,public;
grant select,insert(owner_id,kind,items),delete on public.ddd_saved to authenticated;
grant select,insert(endpoint,subscription),delete on public.ddd_push to authenticated;
create policy own_saved on public.ddd_saved for all to authenticated
 using(owner_id=auth.uid()) with check(owner_id=auth.uid() and exists(select from public.profiles where id=auth.uid() and is_active and role='doctor'));
create policy own_device on public.ddd_push for all to authenticated
 using(owner_id=auth.uid()) with check(owner_id=auth.uid() and exists(select from public.profiles where id=auth.uid() and is_active));
commit;
