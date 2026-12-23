begin;
set local lock_timeout='5s';
-- A projection of source orders, never a second writable booking state.
create function public.my_journey_timeline() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  with events as (
    select 'hotel:'||b.id as id,'hotel'::text as kind,b.hotel_name as title,
      b.check_in::timestamp at time zone 'Asia/Ho_Chi_Minh' as starts_at,
      b.check_out::timestamp at time zone 'Asia/Ho_Chi_Minh' as ends_at,
      '/bookings#hotels'::text as href,
      case when b.payment_status='pending' then 'tentative' else 'confirmed' end as state,
      b.payment_txn_ref='DEMO' as demo
    from public.bookings b where b.user_id=auth.uid() and b.payment_status in ('pending','paid')
      and b.fulfillment_status not in ('rejected','guest_cancelled')
    union all
    select 'tour:'||r.id,'tour',t.title,d.starts_at,d.ends_at,
      '/bookings?tourReservation='||r.id||'#tours',
      case when r.status='requested' then 'tentative' else 'confirmed' end,false
    from public.tour_reservations r join public.tour_departures d on d.id=r.departure_id
      join public.tours t on t.id=d.tour_id
    where r.user_id=auth.uid() and r.status in ('requested','confirmed')
    union all
    select 'bus:'||k.id,'bus',(k.snapshot->'route'->>'from_name')||' → '||(k.snapshot->'route'->>'to_name'),
      (k.snapshot->>'departs_at')::timestamptz,(k.snapshot->>'arrives_at')::timestamptz,
      case when k.roundtrip_id is null then '/bus/ticket/'||k.id else '/bus/roundtrip/ticket/'||k.roundtrip_id end,
      case when k.status='held' then 'tentative' else 'confirmed' end,k.is_simulated
    from public.bus_tickets k where k.user_id=auth.uid() and k.status in ('held','confirmed','boarded')
      and (k.status<>'held' or k.hold_until>now())
    union all
    select 'flight:'||k.id||':'||leg.ordinality,'flight',
      (leg.value->>'origin')||' → '||(leg.value->>'destination'),
      (leg.value->>'departs_at')::timestamptz,(leg.value->>'arrives_at')::timestamptz,
      '/flights/ticket/'||k.id,case when k.status='held' then 'tentative' else 'confirmed' end,true
    from public.flight_demo_bookings k cross join lateral jsonb_array_elements(k.legs) with ordinality leg(value,ordinality)
    where k.user_id=auth.uid() and k.status in ('held','confirmed') and (k.status<>'held' or k.hold_until>now())
  ), upcoming as (
    select * from events where ends_at>now() order by starts_at,id limit 401
  ) select jsonb_build_object('events',coalesce((select jsonb_agg(to_jsonb(e) order by starts_at,id)
      from (select * from upcoming order by starts_at,id limit 400) e),'[]'::jsonb),
    'truncated',(select count(*)>400 from upcoming),'server_now',now()) into result;
  return result;
end $$;
revoke all on function public.my_journey_timeline() from public,anon;
grant execute on function public.my_journey_timeline() to authenticated;
notify pgrst,'reload schema';
commit;
