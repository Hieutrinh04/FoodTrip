begin;
set local lock_timeout='5s';
create function private.flight_demo_booking_json(k public.flight_demo_bookings) returns jsonb
language sql volatile security definer set search_path='' as $$
  select to_jsonb(k)||jsonb_build_object('is_demo',true,'server_now',clock_timestamp(),
    'state_token',md5(jsonb_build_array(k.id,k.status,k.payment_status,k.total_price,k.refund_amount,k.hold_until)::text))
$$;
revoke all on function private.flight_demo_booking_json(public.flight_demo_bookings) from public,anon,authenticated,service_role;

create or replace function private.flight_demo_expire() returns void language plpgsql security definer set search_path='' as $$
begin
  with expired as (update public.flight_demo_bookings set status='expired'
    where status='held' and (hold_until<=clock_timestamp() or exists(select 1 from public.flight_demo_departures f where f.id=any(flight_ids) and f.departs_at<=clock_timestamp())) returning id)
  delete from public.flight_demo_seats where booking_id in (select id from expired);
end $$;

create or replace function public.flight_demo_ticket(p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  perform private.flight_demo_expire();
  select * into k from public.flight_demo_bookings where id=p_ticket;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  return private.flight_demo_booking_json(k);
end $$;
create or replace function public.flight_demo_my_tickets() returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  perform private.flight_demo_expire();
  return coalesce((select jsonb_agg(private.flight_demo_booking_json(k) order by k.created_at desc,k.id) from public.flight_demo_bookings k where user_id=auth.uid()),'[]'::jsonb);
end $$;

create or replace function public.flight_demo_confirm(p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  select * into k from public.flight_demo_bookings where id=p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if k.status in ('cancelled','expired','confirmed') then return private.flight_demo_booking_json(k); end if;
  if k.status<>'held' then raise exception 'ticket-not-active' using errcode='22023'; end if;
  -- Check after acquiring the row lock; a transaction can wait past expiry.
  if k.hold_until is null or k.hold_until<=clock_timestamp() or exists(select 1 from public.flight_demo_departures f where f.id=any(k.flight_ids) and f.departs_at<=clock_timestamp()) then
    update public.flight_demo_bookings set status='expired' where id=k.id returning * into k;
    delete from public.flight_demo_seats where booking_id=k.id;
    return private.flight_demo_booking_json(k);
  end if;
  update public.flight_demo_bookings set status='confirmed',payment_status='paid',paid_at=clock_timestamp(),hold_until=null where id=k.id returning * into k;
  return private.flight_demo_booking_json(k);
end $$;

create function public.flight_demo_cancel_checked(p_ticket uuid,p_token text) returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  select * into k from public.flight_demo_bookings where id=p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if k.status in ('cancelled','expired') then return private.flight_demo_booking_json(k); end if;
  if k.status='held' and (k.hold_until is null or k.hold_until<=clock_timestamp()) then
    update public.flight_demo_bookings set status='expired' where id=k.id returning * into k;
    delete from public.flight_demo_seats where booking_id=k.id;
    return private.flight_demo_booking_json(k);
  end if;
  if k.status not in ('held','confirmed') or exists(select 1 from public.flight_demo_departures f where f.id=any(k.flight_ids) and f.departs_at<=clock_timestamp()) then raise exception 'too-late' using errcode='22023'; end if;
  if p_token is distinct from (private.flight_demo_booking_json(k)->>'state_token') then raise exception 'flight-booking-changed' using errcode='22023'; end if;
  update public.flight_demo_bookings set status='cancelled',cancelled_at=clock_timestamp(),hold_until=null,
    refund_amount=case when payment_status='paid' then total_price else 0 end,
    payment_status=case when payment_status='paid' then 'refunded' else payment_status end where id=k.id returning * into k;
  delete from public.flight_demo_seats where booking_id=k.id;
  return private.flight_demo_booking_json(k);
end $$;
revoke all on function public.flight_demo_cancel_checked(uuid,text) from public,anon;
grant execute on function public.flight_demo_cancel_checked(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
