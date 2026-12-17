create table public.depot_reactions(
 message_id uuid references public.depot_messages(id) on delete cascade,
 actor uuid default auth.uid() references public.profiles(id) on delete cascade,
 symbol text not null check(symbol in ('','👍','🙏','❤️','✅','😊','👀')),
 primary key(message_id,actor)
);
create index depot_reaction_actor on public.depot_reactions(actor);
alter table public.depot_reactions enable row level security;
revoke all on public.depot_reactions from public,anon,authenticated;
grant select,insert(message_id,actor,symbol),update(message_id,actor,symbol) on public.depot_reactions to authenticated;
create policy reaction_read on public.depot_reactions for select to authenticated using(exists(select from public.depot_messages m where m.id=message_id));
create policy reaction_add on public.depot_reactions for insert to authenticated with check(actor=(select auth.uid()) and exists(select from public.depot_messages m where m.id=message_id));
create policy reaction_change on public.depot_reactions for update to authenticated using(actor=(select auth.uid()) and exists(select from public.depot_messages m where m.id=message_id)) with check(actor=(select auth.uid()) and exists(select from public.depot_messages m where m.id=message_id));

create table public.depot_typing(
 doctor_id uuid references public.profiles(id) on delete cascade,
 actor uuid references public.profiles(id) on delete cascade,
 updated timestamptz not null default now(),
 primary key(doctor_id,actor)
);
create index depot_typing_actor on public.depot_typing(actor);
alter table public.depot_typing enable row level security;
revoke all on public.depot_typing from public,anon,authenticated;
grant select,insert(doctor_id,actor),update(doctor_id,actor) on public.depot_typing to authenticated;
create policy typing_read on public.depot_typing for select to authenticated using(public.depot_access(doctor_id));
create policy typing_add on public.depot_typing for insert to authenticated with check(actor=(select auth.uid()) and public.depot_access(doctor_id));
create policy typing_change on public.depot_typing for update to authenticated using(actor=(select auth.uid()) and public.depot_access(doctor_id)) with check(actor=(select auth.uid()) and public.depot_access(doctor_id));
create function depot_internal.typing_tick() returns trigger language plpgsql set search_path='' as $$
begin new.updated:=clock_timestamp();return new;end $$;
create trigger typing_updated before update on public.depot_typing for each row execute function depot_internal.typing_tick();
alter publication supabase_realtime add table public.depot_reactions,public.depot_typing;

-- A missed call leaves an ordinary private thread event without retaining session details.
create function depot_internal.missed_call() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.state='ringing' and new.state='ended' and old.caller_id=auth.uid() and public.depot_access(old.doctor_id) then
 insert into public.depot_messages(doctor_id,sender_id,kind,body,created_at)
 values(old.doctor_id,old.caller_id,'text',case when old.video then 'Missed video call' else 'Missed voice call' end,old.started_at);
 end if;
 return null;
end $$;
revoke all on function depot_internal.missed_call(),depot_internal.typing_tick() from public,anon,authenticated;
create trigger missed_call after update on public.depot_calls for each row execute function depot_internal.missed_call();
select cron.schedule('depot-expire-signals','* * * * *',$$
 with expired as (delete from public.depot_calls where state='ended' or expires_at<=now() returning doctor_id,caller_id,video,started_at,state)
 insert into public.depot_messages(doctor_id,sender_id,kind,body,created_at)
 select doctor_id,caller_id,'text',case when video then 'Missed video call' else 'Missed voice call' end,started_at from expired where state='ringing';
 delete from public.depot_typing where updated<now()-interval '10 minutes';
$$);