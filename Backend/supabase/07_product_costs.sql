-- Apply after 05. Costs are never returned by the public products endpoint.
begin;
create table if not exists public.product_costs (
  product_id uuid primary key references public.products(id) on delete cascade
    deferrable initially deferred,
  cost numeric(14,2) not null check (cost >= 0)
);
alter table public.product_costs enable row level security;
revoke all on public.product_costs from public, anon, authenticated;
grant select on public.product_costs to authenticated;
drop policy if exists "Staff read costs" on public.product_costs;
create policy "Staff read costs" on public.product_costs for select to authenticated
  using ((select public.is_staff()));

-- This write-only input is always cleared by the trigger. Without the trigger
-- the check rejects writes, so a cost cannot accidentally become public.
alter table public.products add column if not exists cost_input numeric(14,2)
  check (cost_input is null);

insert into public.product_costs(product_id,cost)
  select id,purchase_price from public.products where purchase_price > 0
  on conflict (product_id) do nothing;
update public.products set purchase_price = 0 where purchase_price > 0;

create or replace function public.depot_private_cost() returns trigger
language plpgsql security definer set search_path = '' as $$
declare amount numeric := coalesce(new.cost_input, nullif(new.purchase_price,0));
begin
  if amount is not null then
    if not public.is_staff() then raise exception 'Staff only'; end if;
    insert into public.product_costs(product_id,cost) values(new.id,amount)
      on conflict (product_id) do update set cost = excluded.cost;
  end if;
  new.purchase_price := 0;
  new.cost_input := null;
  return new;
end;
$$;
revoke all on function public.depot_private_cost() from public, anon, authenticated;
drop trigger if exists depot_private_cost on public.products;
create trigger depot_private_cost before insert or update of cost_input,purchase_price
  on public.products for each row execute function public.depot_private_cost();
notify pgrst, 'reload schema';
commit;
