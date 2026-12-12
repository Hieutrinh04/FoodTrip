-- A cancelled, partially paid request owes the actual received amount, not
-- the full quoted fare. It uses the same guarded refund workflow as paid tours.
begin;
-- Saved itineraries may predate payment metadata; choose the current valid default.
create or replace function public.tour_reserve_party_with_payment(p_departure uuid,p_adults int,p_children int,p_infants int,p_lodging int,p_single_rooms int,p_name text,p_phone text,p_key uuid,p_expected_price bigint,p_method text) returns uuid
language plpgsql security definer set search_path='' as $$
declare fingerprint text; prior public.tour_reservations; v_id uuid; options jsonb;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  if p_key is null then raise exception 'invalid-seats'; end if;
  fingerprint:=md5(jsonb_build_array(p_departure,p_adults,coalesce(p_children,0),coalesce(p_infants,0),p_lodging,coalesce(p_single_rooms,0),btrim(p_name),btrim(p_phone),p_expected_price,p_method)::text);
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_key::text,0));
  select * into prior from public.tour_reservations where user_id=auth.uid() and request_key=p_key;
  if prior.id is not null then
    if prior.request_payload_hash is distinct from fingerprint then raise exception 'request-key-conflict' using errcode='22023'; end if;
    return prior.id;
  end if;
  v_id:=public.tour_reserve_party(p_departure,p_adults,p_children,p_infants,p_lodging,p_single_rooms,p_name,p_phone,p_key,p_expected_price);
  select public.tour_payment_options(t.operator_id) into options from public.tour_departures d join public.tours t on t.id=d.tour_id where d.id=p_departure;
  perform public.tour_choose_payment(v_id,coalesce(p_method,case when (options->>'online')::boolean then 'online' else 'direct' end));
  update public.tour_reservations set request_payload_hash=fingerprint where tour_reservations.id=v_id;
  return v_id;
end $$;

create function private.tour_partial_refund_on_cancel() returns trigger
language plpgsql security definer set search_path='' as $$
declare received bigint;
begin
  if new.status='cancelled' and old.status<>'cancelled' and new.payment_status='unpaid' and new.refund_status is distinct from 'pending' then
    select coalesce(sum(amount),0) into received from public.payment_transactions
      where reservation_id=new.id and provider='sepay' and outcome='underpaid';
    if received>0 then
      update public.tour_reservations set refund_status='pending',refund_amount=received where id=new.id;
    end if;
  end if;
  return null;
end $$;
revoke all on function private.tour_partial_refund_on_cancel() from public,anon,authenticated,service_role;
create trigger tour_partial_refund_cancel after update of status on public.tour_reservations
  for each row execute function private.tour_partial_refund_on_cancel();
create function private.tour_partial_refund_receipts() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.payment_status='unpaid' and old.refund_status='pending' and new.refund_status='completed' then
    update public.payment_transactions set outcome='refunded-partial'
      where reservation_id=new.id and provider='sepay' and outcome='underpaid';
  end if;
  return null;
end $$;
revoke all on function private.tour_partial_refund_receipts() from public,anon,authenticated,service_role;
create trigger tour_partial_refund_receipts after update of refund_status on public.tour_reservations
  for each row execute function private.tour_partial_refund_receipts();
notify pgrst,'reload schema';
commit;
