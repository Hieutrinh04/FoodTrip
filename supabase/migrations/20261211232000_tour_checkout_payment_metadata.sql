begin;
create or replace function public.tour_reserve_party_with_payment(p_departure uuid,p_adults int,p_children int,p_infants int,p_lodging int,p_single_rooms int,p_name text,p_phone text,p_key uuid,p_expected_price bigint,p_method text) returns uuid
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
  perform public.tour_choose_payment(v_id,coalesce(p_method,(select payment_method from public.tour_reservations where id=v_id)));
  update public.tour_reservations set request_payload_hash=fingerprint where tour_reservations.id=v_id;
  return v_id;
end $$;

alter function public.tour_detail(uuid) rename to tour_detail_base;
alter function public.tour_detail_base(uuid) set schema private;
revoke all on function private.tour_detail_base(uuid) from public,anon,authenticated,service_role;
create function public.tour_detail(p_tour uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare j jsonb; options jsonb; op uuid;
begin
  j:=private.tour_detail_base(p_tour);
  if j is null then return null; end if;
  select operator_id into op from public.tours where id=p_tour;
  options:=public.tour_payment_options(op);
  return j||jsonb_build_object('payment',options,'departures',coalesce((select jsonb_agg(d||jsonb_build_object('payment',options) order by n) from jsonb_array_elements(j->'departures') with ordinality as a(d,n)),'[]'::jsonb));
end $$;
revoke all on function public.tour_detail(uuid) from public;
grant execute on function public.tour_detail(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
