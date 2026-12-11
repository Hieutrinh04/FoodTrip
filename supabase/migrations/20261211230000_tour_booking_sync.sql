begin;
set local lock_timeout='5s';
alter table public.tour_reservations add column request_payload_hash text;

-- Seats and the customer's chosen payment method commit together.
create function public.tour_reserve_party_with_payment(p_departure uuid,p_adults int,p_children int,p_infants int,p_lodging int,p_single_rooms int,p_name text,p_phone text,p_key uuid,p_expected_price bigint,p_method text) returns uuid
language plpgsql security definer set search_path='' as $$
declare fingerprint text; prior public.tour_reservations; v_id uuid;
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
  perform public.tour_choose_payment(v_id,p_method);
  update public.tour_reservations set request_payload_hash=fingerprint where tour_reservations.id=v_id;
  return v_id;
end $$;
create function public.tour_request_for_key(p_key uuid) returns uuid
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  return(select id from public.tour_reservations where user_id=auth.uid() and request_key=p_key);
end $$;

create function private.tour_refund_token(r public.tour_reservations) returns text
language sql immutable set search_path='' as $$
  select md5(jsonb_build_array(r.id,r.refund_status,r.refund_amount,r.refund_bank,r.refund_account,r.refund_holder)::text)
$$;
revoke all on function private.tour_refund_token(public.tour_reservations) from public,anon,authenticated,service_role;
create function public.admin_tour_refunds() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'guest_name',r.guest_name,'phone',r.phone,
    'total_price',r.total_price,'refund_amount',r.refund_amount,'refund_bank',r.refund_bank,'refund_account',r.refund_account,
    'refund_holder',r.refund_holder,'note',r.note,'created_at',r.created_at,'payment_code',r.payment_code,
    'tour_snapshot',r.tour_snapshot,'refund_token',private.tour_refund_token(r)) order by r.created_at,r.id)
    from public.tour_reservations r where refund_status='pending'),'[]'::jsonb);
end $$;
create function public.admin_complete_tour_refund_checked(p_reservation uuid,p_reference text,p_token text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.tour_reservations;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  select * into r from public.tour_reservations where id=p_reservation for update;
  if r.id is null then raise exception 'booking-not-found'; end if;
  if r.refund_status='completed' then return; end if;
  if r.refund_status<>'pending' then raise exception 'no-pending-refund' using errcode='22023'; end if;
  if p_token is distinct from private.tour_refund_token(r) then raise exception 'refund-changed' using errcode='22023'; end if;
  if char_length(btrim(coalesce(r.refund_bank,'')))<2 or coalesce(r.refund_account,'')!~'^[0-9]{6,20}$'
    or char_length(btrim(coalesce(r.refund_holder,'')))<2 then raise exception 'refund-account-required' using errcode='22023'; end if;
  perform public.admin_complete_tour_refund(p_reservation,p_reference);
end $$;
revoke all on function public.admin_complete_tour_refund(uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.tour_reserve_party_with_payment(uuid,int,int,int,int,int,text,text,uuid,bigint,text),public.tour_request_for_key(uuid),public.admin_tour_refunds(),public.admin_complete_tour_refund_checked(uuid,text,text) from public,anon;
grant execute on function public.tour_reserve_party_with_payment(uuid,int,int,int,int,int,text,text,uuid,bigint,text),public.tour_request_for_key(uuid),public.admin_tour_refunds(),public.admin_complete_tour_refund_checked(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
