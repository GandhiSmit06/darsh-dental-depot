create function public.depot_access(d uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from public.profiles me where me.id=auth.uid() and me.is_active and
 ((me.role='doctor' and me.id=d) or (me.role='shop_owner' and exists(select from public.profiles p where p.id=d and p.role='doctor' and p.is_active))))
$$;
create function public.depot_open() returns boolean language sql stable set search_path='' as $$
 select extract(isodow from t)<7 and t::time >= time '10:00' and t::time < time '20:30' from (select now() at time zone 'Asia/Kolkata' t) s
$$;

create table public.depot_messages(
 id uuid primary key default gen_random_uuid(),
 doctor_id uuid not null references public.profiles(id) on delete cascade,
 sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 kind text not null, body text not null,
 created_at timestamptz not null default clock_timestamp(), read_at timestamptz,
 check ((kind='text' and length(trim(body)) between 1 and 2000) or
 (kind in ('image','audio') and body=doctor_id::text||'/'||sender_id::text||'/'||id::text||'/'||kind))
);
create index depot_history on public.depot_messages(doctor_id,created_at desc,id desc);
create index depot_unread on public.depot_messages(doctor_id,sender_id) where read_at is null;
create index depot_sender on public.depot_messages(sender_id);
alter table public.depot_messages enable row level security;
revoke all on public.depot_messages from public,anon,authenticated;
grant select,insert(id,doctor_id,kind,body),update(read_at) on public.depot_messages to authenticated;
create policy thread_view on public.depot_messages for select to authenticated using(public.depot_access(doctor_id));
create policy thread_send on public.depot_messages for insert to authenticated with check(public.depot_access(doctor_id) and sender_id=(select auth.uid()));
create policy thread_read on public.depot_messages for update to authenticated using(public.depot_access(doctor_id) and sender_id<>(select auth.uid()) and read_at is null) with check(read_at is not null and read_at<=clock_timestamp()+interval '1 minute');

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('depot-chat','depot-chat',false,6291456,array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/ogg']);
create policy chat_upload on storage.objects for insert to authenticated with check(
 bucket_id='depot-chat' and case when name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f-]{36}/[0-9a-f-]{36}/(audio|image)$'
 then public.depot_access(split_part(name,'/',1)::uuid) and split_part(name,'/',2)=(select auth.uid())::text else false end);
create policy chat_download on storage.objects for select to authenticated using(
 bucket_id='depot-chat' and exists(select from public.depot_messages m where m.kind in ('image','audio') and m.body=name));
create index depot_files on public.depot_messages(body) where kind in ('image','audio');

create table public.depot_calls(
 id uuid primary key, doctor_id uuid not null references public.profiles(id) on delete cascade,
 caller_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 video boolean not null, offer text, answer text, state text not null default 'ringing',
 started_at timestamptz not null default now(), caller_ping timestamptz, peer_ping timestamptz, expires_at timestamptz not null,
 exclude using gist (tstzrange(started_at,expires_at,'[)') with &&) where(state in ('ringing','active'))
);
create index depot_call_doctor on public.depot_calls(doctor_id);
create index depot_call_sender on public.depot_calls(caller_id);
alter table public.depot_calls enable row level security;
revoke all on public.depot_calls from public,anon,authenticated;
grant select,insert(id,doctor_id,video,offer),update(state,answer) on public.depot_calls to authenticated;
create policy calls_view on public.depot_calls for select to authenticated using(public.depot_access(doctor_id));
create policy calls_create on public.depot_calls for insert to authenticated with check(public.depot_access(doctor_id) and caller_id=(select auth.uid()));
create policy calls_update on public.depot_calls for update to authenticated using(public.depot_access(doctor_id)) with check(public.depot_access(doctor_id));
create function public.depot_signal() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  if not public.depot_open() or coalesce(length(new.offer),0) not between 10 and 65536 then raise exception 'Unavailable'; end if;
  new.expires_at:=now()+interval '45 seconds';
 elsif new.state='ended' then
  new.offer:=null; new.answer:=null;
 elsif old.expires_at<=now() or old.state='ended' or new.state<>'active' then raise exception 'Call expired';
 elsif old.state='ringing' then
  if old.caller_id=auth.uid() or not public.depot_open() or coalesce(length(new.answer),0) not between 10 and 65536 then raise exception 'Cannot answer'; end if;
  new.caller_ping:=now(); new.peer_ping:=now(); new.expires_at:=now()+interval '50 seconds';
 else
  new.answer:=old.answer;
  if auth.uid()=old.caller_id then new.caller_ping:=now(); else new.peer_ping:=now(); end if;
  new.expires_at:=least(new.caller_ping,new.peer_ping)+interval '50 seconds';
 end if;
 return new;
end $$;
create trigger depot_signalling before insert or update on public.depot_calls for each row execute function public.depot_signal();

create function public.depot_inbox() returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('open',public.depot_open(),'call',(select to_jsonb(c) from public.depot_calls c where c.state<>'ended' and c.expires_at>now() limit 1),
 'threads',coalesce((select jsonb_agg(t order by t.at desc nulls last,t.name) from (
 select p.id,coalesce(nullif(p.clinic_name,''),p.full_name) as name,p.full_name as doctor,
 last_msg.created_at as at,case last_msg.kind when 'image' then 'Photo' when 'audio' then 'Voice message' else left(last_msg.body,80) end as preview,
 (select count(*) from public.depot_messages m where m.doctor_id=p.id and m.read_at is null and m.sender_id<>auth.uid()) as unread
 from public.profiles p left join lateral (select * from public.depot_messages m where m.doctor_id=p.id order by m.created_at desc,m.id desc limit 1) last_msg on true
 where p.role='doctor' and public.depot_access(p.id)) t),'[]'::jsonb))
$$;
revoke execute on function public.depot_access(uuid),public.depot_open(),public.depot_signal(),public.depot_inbox() from public,anon,authenticated;
grant execute on function public.depot_access(uuid),public.depot_open(),public.depot_inbox() to authenticated;
alter publication supabase_realtime add table public.depot_messages,public.depot_calls;
select cron.schedule('depot-expire-signals','*/5 * * * *',$$delete from public.depot_calls where expires_at<=now() or state='ended'$$);
