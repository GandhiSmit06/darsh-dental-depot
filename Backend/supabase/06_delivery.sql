-- Record cash collected only for a delivered web order. Never settle an
-- online payment from a browser or generate fresh bills for legacy orders.
begin;
alter table public.orders
  add column if not exists cod_collected_at timestamptz,
  add column if not exists cod_collected_by uuid;

create or replace function public.record_cod_collection(p_order_id uuid, p_total numeric)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'Staff access required'; end if;
  update public.orders set payment_status='paid',updated_at=now(),
      cod_collected_at=now(),cod_collected_by=auth.uid()
    where id=p_order_id and payment_method='cod' and order_status='delivered'
      and payment_status='pending' and total_price=p_total and invoice_number is not null;
  return found;
end;
$$;
revoke all on function public.record_cod_collection(uuid,numeric) from public,anon;
grant execute on function public.record_cod_collection(uuid,numeric) to authenticated;

-- Delivery and tax breakdown on this storefront are local to Gujarat.
create or replace function public.validate_depot_delivery()
returns trigger language plpgsql set search_path = '' as $$
declare a jsonb:=new.shipping_address;
begin
  if coalesce(a->>'city','') <> 'Vadodara' or coalesce(a->>'state','') <> 'Gujarat'
    or coalesce(a->>'pincode','') !~ '^[1-9][0-9]{5}$'
    or regexp_replace(coalesce(a->>'contactPhone',''),'[[:space:]-]','','g') !~ '^([+]?91)?[6-9][0-9]{9}$'
    or coalesce(nullif(trim(a->>'contactName'),''),nullif(trim(a->>'clinicName'),'')) is null
    then raise exception 'Please check the clinic name, Vadodara address, PIN code and phone number'; end if;
  if coalesce(a->>'gstin','') <> '' and a->>'gstin' !~ '^24[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$'
    then raise exception 'Please check your Gujarat GSTIN'; end if;
  return new;
end;
$$;
drop trigger if exists validate_depot_delivery on public.orders;
create trigger validate_depot_delivery before insert on public.orders
  for each row when (new.request_id is not null) execute function public.validate_depot_delivery();
commit;
