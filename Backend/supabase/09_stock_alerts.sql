-- Supabase. Only real products are stored in public.products.
begin;
create extension if not exists pg_cron;
create extension if not exists http with schema extensions;
create schema if not exists depot_alerts;
revoke all on schema depot_alerts from public, anon, authenticated;
create table if not exists depot_alerts.queue (
  product_id uuid primary key,
  episode uuid not null default gen_random_uuid(),
  queued_at timestamptz not null default now(),
  due_at timestamptz not null default now(),
  attempts int not null default 0,
  state text not null default 'pending',
  last_status int,
  message_id text
);
revoke all on depot_alerts.queue from public, anon, authenticated;

create or replace function depot_alerts.track() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from depot_alerts.queue where product_id = old.id;
  elsif new.stock >= 5 or new.status = 'inactive' then
    delete from depot_alerts.queue where product_id = new.id;
  elsif tg_op = 'INSERT' or old.stock >= 5 or old.status = 'inactive' then
    insert into depot_alerts.queue(product_id) values (new.id) on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function depot_alerts.track() from public, anon, authenticated;
drop trigger if exists depot_low_stock on public.products;
create trigger depot_low_stock after insert or update of stock,status or delete on public.products
for each row execute function depot_alerts.track();

insert into depot_alerts.queue(product_id)
select id from public.products where stock < 5 and status <> 'inactive'
on conflict do nothing;

-- No HTTP or credential access during checkout. Process one item per cron tick.
create or replace function depot_alerts.send_one() returns void
language plpgsql security definer set search_path = '' as $$
declare
  item record;
  cfg jsonb;
  response extensions.http_response;
  mid text;
  outcome text := 'review';
begin
  if not pg_try_advisory_xact_lock(793451923) then return; end if;
  if not exists(select from depot_alerts.queue where state='pending' and due_at <= now()) then return; end if;
  select decrypted_secret::jsonb into cfg from vault.decrypted_secrets where name='ddd_stock_whatsapp';
  if cfg is null or not (cfg ?& array['token','sender','recipient','version','template','language'])
     or coalesce(cfg->>'sender','') !~ '^[0-9]+$'
     or coalesce(cfg->>'recipient','') !~ '^[1-9][0-9]{7,14}$'
     or coalesce(cfg->>'version','') !~ '^v[0-9]+[.]0$'
     or coalesce(cfg->>'token','') = '' then return; end if;
  select q.episode, q.product_id, q.attempts, p.name, p.sku, p.stock into item
  from depot_alerts.queue q join public.products p on p.id=q.product_id
  where q.state='pending' and q.due_at<=now() and p.stock<5 and p.status <> 'inactive'
  order by q.due_at, q.product_id limit 1;
  if not found then return; end if;
  begin
    perform set_config('http.curlopt_timeout_ms','4000',true);
    select * into response from extensions.http((
      'POST', 'https://graph.facebook.com/'||(cfg->>'version')||'/'||(cfg->>'sender')||'/messages',
      array[extensions.http_header('Authorization','Bearer '||(cfg->>'token'))],
      'application/json',
      jsonb_build_object('messaging_product','whatsapp','to',cfg->>'recipient','type','template',
        'template',jsonb_build_object('name',cfg->>'template','language',jsonb_build_object('code',cfg->>'language'),
          'components',jsonb_build_array(jsonb_build_object('type','body','parameters',jsonb_build_array(
            jsonb_build_object('type','text','text',left(regexp_replace(item.name,'[[:space:]]+',' ','g'),150)),
            jsonb_build_object('type','text','text',coalesce(nullif(item.sku,''),item.product_id::text)),
            jsonb_build_object('type','text','text',item.stock::text)
          )))))::text
    )::extensions.http_request);
    if response.status between 200 and 299 then
      mid := response.content::jsonb #>> '{messages,0,id}';
      if mid is not null then outcome := 'accepted'; end if;
    elsif (response.status=429 or response.status between 500 and 599) and item.attempts<4 then
      outcome := 'pending';
    end if;
  exception when others then
    -- Timeouts can follow acceptance. Do not blindly send a duplicate.
    outcome := 'review';
  end;
  update depot_alerts.queue set state=outcome, attempts=attempts+1, last_status=response.status,
    message_id=mid, due_at=now()+interval '2 minutes' * power(2,attempts)
  where product_id=item.product_id and episode=item.episode;
end $$;
revoke all on function depot_alerts.send_one() from public, anon, authenticated;
select cron.schedule('ddd-low-stock','* * * * *','select depot_alerts.send_one()');
commit;
