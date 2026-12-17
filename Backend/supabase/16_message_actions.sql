-- Keep conversation order intact on retraction. Storage reads require the original message path.
alter table public.depot_messages
 add column delivered_at timestamptz,
 add column edited_at timestamptz,
 add column deleted_at timestamptz;

create table public.depot_stars(
 message_id uuid references public.depot_messages(id) on delete cascade,
 actor uuid default auth.uid() references public.profiles(id) on delete cascade,
 primary key(actor,message_id)
);
create index depot_star_target on public.depot_stars(message_id);
alter table public.depot_stars enable row level security;
revoke all on public.depot_stars from public,anon,authenticated;
grant select,insert(message_id),delete on public.depot_stars to authenticated;
create policy star_private on public.depot_stars for all to authenticated
 using(actor=(select auth.uid()) and exists(select from public.depot_messages m where m.id=message_id and m.deleted_at is null))
 with check(actor=(select auth.uid()) and exists(select from public.depot_messages m where m.id=message_id and m.deleted_at is null));

-- Only the sender may change their message. Reject stale edits from another device.
create function public.depot_change(target uuid, replacement text, expected timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.depot_messages m set
   kind='text', body=coalesce(btrim(replacement),'This message was deleted'),
   deleted_at=case when replacement is null then clock_timestamp() end,
   edited_at=case when replacement is not null then clock_timestamp() else m.edited_at end
 where m.id=target and m.sender_id=auth.uid() and public.depot_access(m.doctor_id)
   and m.deleted_at is null and m.edited_at is not distinct from expected
   and (replacement is null or (m.kind='text' and length(replacement)<=2000 and replacement ~ '[^[:space:]]'));
 if not found then return false; end if;
 if replacement is null then
   delete from public.depot_stars where message_id=target;
   delete from public.depot_reactions where message_id=target;
 end if;
 return true;
end $$;

-- Acknowledge receipt only when the recipient has fetched the thread.
create function public.depot_received(targets uuid[], seen boolean)
returns void language plpgsql security definer set search_path='' as $$
declare stamp timestamptz:=clock_timestamp();
begin
 update public.depot_messages m
 set delivered_at=coalesce(m.delivered_at,stamp),
     read_at=case when seen then stamp end
 where m.id=any(targets) and m.sender_id<>auth.uid() and public.depot_access(m.doctor_id)
 and m.read_at is null and (seen or m.delivered_at is null);
end $$;
revoke all on function public.depot_received(uuid[],boolean), public.depot_change(uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.depot_received(uuid[],boolean), public.depot_change(uuid,text,timestamptz) to authenticated;
