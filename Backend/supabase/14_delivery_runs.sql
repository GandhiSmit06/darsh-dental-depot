create table public.depot_runs(
 order_id uuid primary key references public.orders(id) on delete cascade,
 rider text not null check(length(btrim(rider)) between 1 and 80),
 planned date not null,
 stop_number integer not null check(stop_number between 1 and 500),
 outcome text not null default 'assigned' check(outcome in ('assigned','retry','rescheduled')),
 note text not null default '' check(length(note)<=300)
);
alter table public.depot_runs enable row level security;
revoke all on public.depot_runs from public,anon,authenticated;
grant select,insert,update on public.depot_runs to authenticated;
create policy run_owner on public.depot_runs for all to authenticated using(
 exists(select from public.profiles where id=(select auth.uid()) and is_active and role='shop_owner')
) with check(
 exists(select from public.profiles where id=(select auth.uid()) and is_active and role='shop_owner')
 and exists(select from public.orders o where o.id=order_id and o.order_status in ('processing','shipped'))
);
create index depot_runs_by_day on public.depot_runs(planned,rider,stop_number);