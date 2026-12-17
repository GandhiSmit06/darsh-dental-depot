create schema if not exists depot_internal;
revoke all on schema depot_internal from public,anon;
grant usage on schema depot_internal to authenticated;

create table public.clinic_terms(
 doctor_id uuid primary key references public.profiles(id) on delete cascade,
 days integer not null default 4 check(days between 1 and 90),
 ceiling numeric(12,2) check(ceiling>=0)
);
alter table public.clinic_terms enable row level security;
revoke all on public.clinic_terms from anon,public,authenticated;
grant select,insert,update on public.clinic_terms to authenticated;
create policy terms_read on public.clinic_terms for select to authenticated using(public.depot_access(doctor_id));
create policy terms_owner on public.clinic_terms for all to authenticated
 using(public.depot_access(doctor_id) and doctor_id<>(select auth.uid()))
 with check(public.depot_access(doctor_id) and doctor_id<>(select auth.uid()));

alter table public.orders add column credit_days integer not null default 4;
create function depot_internal.terms() returns trigger language plpgsql security definer set search_path='' as $$
declare t public.clinic_terms;
begin
 if tg_op='INSERT' then
  new.credit_days:=4;
  if new.pay_plan='later' then
   select * into t from public.clinic_terms where doctor_id=new.user_id;
   if new.total_price>t.ceiling then raise exception 'Above clinic Pay Later limit. Choose another payment method.';end if;
   new.credit_days:=coalesce(t.days,4);
  end if;
 else
  new.credit_days:=old.credit_days;
  if old.pay_plan='later' and old.order_status<>'delivered' and new.order_status='delivered' then
   new.due_at:=now()+make_interval(days=>old.credit_days);
  end if;
 end if;
 return new;
end $$;
revoke all on function depot_internal.terms() from public,anon,authenticated;
-- Run after the existing payment guard. Already approved orders keep their four days.
create trigger zz_depot_terms before insert or update on public.orders for each row execute function depot_internal.terms();

create table depot_internal.handoffs(
 order_id uuid primary key references public.orders(id) on delete cascade,
 code text, expires timestamptz, attempts int default 0, confirmed timestamptz
);
alter table depot_internal.handoffs enable row level security;
revoke all on depot_internal.handoffs from anon,public,authenticated;
create function depot_internal.handoff(p_id uuid,p_code text) returns text language plpgsql security definer set search_path='' as $$
declare d uuid; s text; h depot_internal.handoffs;
begin
 select user_id,order_status into d,s from public.orders where id=p_id for update;
 if d is null or not public.depot_access(d) or s not in ('shipped','delivered') then raise exception 'Unavailable'; end if;
 select * into h from depot_internal.handoffs where order_id=p_id for update;
 if h.confirmed is not null then return 'verified'; end if;
 if s<>'shipped' then return 'manual';end if;
 if auth.uid()=d then
  if h.code is null or h.expires<=now() then
   insert into depot_internal.handoffs(order_id,code,expires)
   values(p_id,lpad(((('x'||left(replace(gen_random_uuid()::text,'-',''),7))::bit(28)::int)%1000000)::text,6,'0'),now()+interval '10 minutes')
   on conflict(order_id) do update set code=excluded.code,expires=excluded.expires,attempts=0 returning * into h;
  end if;
  if h.attempts>=5 then return 'locked'; end if;
  return h.code;
 end if;
 if h.code is null or h.expires<=now() then return 'expired'; end if;
 if h.attempts>=5 then return 'locked';end if;
 if h.code is distinct from p_code then
  update depot_internal.handoffs set attempts=attempts+1 where order_id=p_id;
  return 'incorrect';
 end if;
 update depot_internal.handoffs set code=null,confirmed=now() where order_id=p_id;
 return 'verified';
end $$;
create function public.depot_handoff(p_id uuid,p_code text) returns text language sql security invoker set search_path='' as $$ select depot_internal.handoff(p_id,p_code) $$;
revoke all on function depot_internal.handoff(uuid,text),public.depot_handoff(uuid,text) from anon,public;
grant execute on function depot_internal.handoff(uuid,text),public.depot_handoff(uuid,text) to authenticated;