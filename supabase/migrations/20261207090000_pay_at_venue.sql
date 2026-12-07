-- Paying now or paying at the place, as on Agoda.
--
-- Until now a traveller paid FoodTrip for every partner room (SePay transfer,
-- FoodTrip pays the property less commission), and for a tour either paid
-- FoodTrip once the operator confirmed or, with an operator still on the old
-- terms, paid the operator however it said.
--
-- Each partner now chooses what it offers, and the traveller chooses among it
-- when booking:
--   online       "Thanh toán ngay": the traveller pays FoodTrip, which holds
--                the money and pays the partner at settlement, less commission.
--   at_property  (rooms) / direct (tours) "Trả tại chỗ": nothing is paid on
--                FoodTrip. The guest pays the hotel at check-in, or the
--                operator on the day; the partner owes FoodTrip the commission.
--
-- Settlement nets both: what FoodTrip received minus commission on everything
-- completed. Positive, FoodTrip pays the partner; negative, the partner pays
-- FoodTrip. Tours already settled this way (20261119100000); stays now do too.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

-- ───────────────────────────────────────────────────────── What partners offer

alter table public.properties
  add column if not exists pay_online boolean not null default true,
  add column if not exists pay_at_property boolean not null default false;
alter table public.properties drop constraint if exists properties_payment_option;
alter table public.properties add constraint properties_payment_option check (pay_online or pay_at_property);

alter table public.tour_operators
  add column if not exists pay_online boolean not null default true,
  add column if not exists pay_direct boolean not null default true;

-- A property owner sets how its guests may pay; at least one way stays on.
create or replace function public.manager_set_payment_options(p_property uuid, p_online boolean, p_at_property boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.property_managers where property_id = p_property and user_id = auth.uid() and role = 'owner') then
    raise exception 'owners-only' using errcode = '42501';
  end if;
  if not (coalesce(p_online, false) or coalesce(p_at_property, false)) then
    raise exception 'payment-option-required' using errcode = '22023';
  end if;
  update public.properties set pay_online = p_online, pay_at_property = p_at_property where id = p_property;
  perform public.admin_log('hotel.payment_options', 'properties', p_property::text,
    jsonb_build_object('online', p_online, 'at_property', p_at_property));
end $$;
revoke all on function public.manager_set_payment_options(uuid, boolean, boolean) from public, anon;
grant execute on function public.manager_set_payment_options(uuid, boolean, boolean) to authenticated;

-- What an operator's travellers may choose. Paying online needs FoodTrip to
-- collect for the operator (terms v3 and a payout account); without that the
-- traveller always pays the operator, whatever the switch says.
create or replace function public.tour_payment_options(p_operator uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('online', v.online, 'direct', o.pay_direct or not v.online)
  from public.tour_operators o
  cross join lateral (select public.tour_collects_online(o.id) and o.pay_online as online) v
  where o.id = p_operator
$$;
revoke all on function public.tour_payment_options(uuid) from public;
grant execute on function public.tour_payment_options(uuid) to anon, authenticated;

create or replace function public.tour_set_payment_options(p_operator uuid, p_online boolean, p_direct boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.tour_members m join public.tour_operators o on o.id = m.operator_id
    where m.operator_id = p_operator and m.user_id = auth.uid() and m.role = 'owner' and o.status = 'approved') then
    raise exception 'owners-only' using errcode = '42501';
  end if;
  if not (coalesce(p_online, false) or coalesce(p_direct, false)) then
    raise exception 'payment-option-required' using errcode = '22023';
  end if;
  update public.tour_operators set pay_online = p_online, pay_direct = p_direct where id = p_operator;
  perform public.admin_log('tour.payment_options', 'tour_operators', p_operator::text,
    jsonb_build_object('online', p_online, 'direct', p_direct));
end $$;
revoke all on function public.tour_set_payment_options(uuid, boolean, boolean) from public, anon;
grant execute on function public.tour_set_payment_options(uuid, boolean, boolean) to authenticated;

-- ───────────────────────────────────────────────────────── Rooms

alter table public.bookings
  add column if not exists payment_method text not null default 'online';
alter table public.bookings drop constraint if exists bookings_payment_method_check;
alter table public.bookings add constraint bookings_payment_method_check check (payment_method in ('online', 'at_property'));

-- The booking page learns what it may offer along with the rooms.
create or replace function public.hotel_room_quote(p_hotel text,p_in date,p_out date,p_guests int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.properties; result jsonb;
begin
  select * into p from public.properties where hotel_place_id=p_hotel;
  if p.id is null or not p.inventory_enabled then return jsonb_build_object('managed',false,'rooms','[]'::jsonb); end if;
  if p_in is null or p_out is null or p_in < (now() at time zone 'Asia/Ho_Chi_Minh')::date
    or p_out<=p_in or p_out-p_in>30 or p_guests is null or p_guests not between 1 and 20 then raise exception 'invalid-dates'; end if;
  select coalesce(jsonb_agg(q),'[]'::jsonb) into result from (
    select r.id,r.name,r.capacity,sum(coalesce(c.nightly_price,r.nightly_price))::bigint as total_price,
      min(greatest(0,coalesce(c.quantity,r.quantity)-public.room_reserved(r.id,d::date)))::int as rooms_left
    from public.room_inventory r cross join generate_series(p_in,p_out-1,interval '1 day') d
    left join public.room_calendar c on c.room_id=r.id and c.stay_date=d::date
    where r.property_id=p.id and r.active and p.active and r.capacity>=p_guests
    group by r.id order by r.nightly_price,r.id
  ) q;
  return jsonb_build_object('managed',true,'rooms',result,
    'payment',jsonb_build_object('online',p.pay_online,'at_property',p.pay_at_property));
end $$;
revoke all on function public.hotel_room_quote(text,date,date,int) from public;
grant execute on function public.hotel_room_quote(text,date,date,int) to anon,authenticated;

-- The inventory guard also checks the way of paying is one the property offers,
-- and keeps it fixed once booked.
create or replace function public.guard_inventory_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.properties; r public.room_inventory; d date; stock int; price bigint; total bigint:=0;
begin
  select * into p from public.properties where hotel_place_id=new.hotel_place_id for share;
  if p.id is null or not p.inventory_enabled then return new; end if;
  if TG_OP='UPDATE' then
    if (new.hotel_place_id,new.room_key,new.check_in,new.check_out,new.guests,new.total_price,new.price_per_night,new.nights,new.inventory_request_key,new.payment_method)
       is distinct from (old.hotel_place_id,old.room_key,old.check_in,old.check_out,old.guests,old.total_price,old.price_per_night,old.nights,old.inventory_request_key,old.payment_method)
       then raise exception 'inventory-booking-immutable'; end if;
    if new.payment_status not in ('pending','paid') or new.fulfillment_status in ('rejected','no_show','guest_cancelled') then return new; end if;
    if old.payment_status in ('pending','paid') and old.fulfillment_status not in ('rejected','no_show','guest_cancelled') then return new; end if;
  end if;
  if TG_OP='INSERT' and ((new.payment_method='online' and not p.pay_online) or (new.payment_method='at_property' and not p.pay_at_property)) then
    raise exception 'payment-method-unavailable';
  end if;
  select * into r from public.room_inventory where property_id=p.id and id::text=new.room_key for update;
  if r.id is null or not r.active or not p.active then raise exception 'room-unavailable'; end if;
  if new.check_in is null or new.check_out is null or new.check_in<(now() at time zone 'Asia/Ho_Chi_Minh')::date
    or new.check_out<=new.check_in or new.check_out-new.check_in>30 or new.guests not between 1 and r.capacity then raise exception 'invalid-dates'; end if;
  for d in select generate_series(new.check_in,new.check_out-1,interval '1 day')::date loop
    select c.quantity,c.nightly_price into stock,price from public.room_calendar c where c.room_id=r.id and c.stay_date=d;
    stock:=coalesce(stock,r.quantity); price:=coalesce(price,r.nightly_price);
    if public.room_reserved(r.id,d,new.id)>=stock then raise exception 'room-sold-out'; end if;
    total:=total+price;
  end loop;
  if TG_OP='INSERT' then
    if new.total_price is distinct from total then raise exception 'price-changed'; end if;
    new.hotel_name:=p.name; new.hotel_address:=p.address; new.room_name:=r.name;
    new.nights:=new.check_out-new.check_in; new.total_price:=total;
    new.price_per_night:=round(total::numeric/new.nights);
  end if;
  return new;
end $$;
revoke all on function public.guard_inventory_booking() from public;

-- Travellers cannot change how they pay, nor cancel a pay-at-hotel booking by
-- a bare update (it goes through guest_cancel_booking, which tells the hotel).
create or replace function public.bookings_guard_client_update()
returns trigger language plpgsql as $$
begin
  if not public.bookings_is_client_request() then
    return new;
  end if;
  if new.user_id is distinct from old.user_id
     or new.total_price is distinct from old.total_price
     or new.price_per_night is distinct from old.price_per_night
     or new.nights is distinct from old.nights
     or new.check_in is distinct from old.check_in
     or new.check_out is distinct from old.check_out
     or new.hotel_place_id is distinct from old.hotel_place_id
     or new.room_key is distinct from old.room_key
     or new.payment_txn_ref is distinct from old.payment_txn_ref
     or new.payment_code is distinct from old.payment_code
     or new.payment_provider is distinct from old.payment_provider
     or new.payment_method is distinct from old.payment_method
     or new.paid_at is distinct from old.paid_at
     or new.fulfillment_status is distinct from old.fulfillment_status
     or new.hotel_note is distinct from old.hotel_note
     or new.fulfillment_updated_at is distinct from old.fulfillment_updated_at
     or new.settlement_id is distinct from old.settlement_id
     or new.refund_amount is distinct from old.refund_amount
     or new.refund_status is distinct from old.refund_status
     or new.refund_bank is distinct from old.refund_bank
     or new.refund_account is distinct from old.refund_account
     or new.refund_holder is distinct from old.refund_holder
     or new.refund_reference is distinct from old.refund_reference
     or new.refunded_at is distinct from old.refunded_at
     or new.cancelled_at is distinct from old.cancelled_at
     or new.cancel_reason is distinct from old.cancel_reason then
    raise exception 'bookings: these fields cannot be changed after booking' using errcode = '42501';
  end if;
  if new.payment_status is distinct from old.payment_status
     and not (old.payment_status = 'pending' and new.payment_status = 'cancelled' and old.payment_method = 'online') then
    raise exception 'bookings: payment status is set by the payment gateway' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Reserving takes the way of paying; leaving it out keeps the old behaviour.
drop function if exists public.reserve_partner_room(uuid,date,date,int,text,text,text,bigint,uuid);
create function public.reserve_partner_room(p_room uuid,p_in date,p_out date,p_guests int,p_name text,p_phone text,p_email text,p_total bigint,p_key uuid,p_method text default 'online')
returns public.bookings language plpgsql security definer set search_path='' as $$
declare r public.room_inventory; p public.properties; b public.bookings;
begin
  if auth.uid() is null then raise exception 'login-required'; end if;
  if p_key is null or length(btrim(coalesce(p_name,''))) not between 2 and 150
    or length(coalesce(p_phone,''))>30 or length(coalesce(p_email,''))>320 then raise exception 'invalid-guest'; end if;
  if coalesce(p_method,'') not in ('online','at_property') then raise exception 'payment-method-unavailable'; end if;
  -- A hotel collecting at check-in needs a way to reach the guest.
  if p_method='at_property' and length(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g'))<9 then raise exception 'invalid-guest'; end if;
  select pr.* into p from public.properties pr join public.room_inventory ri on ri.property_id=pr.id where ri.id=p_room for share of pr;
  select * into r from public.room_inventory where id=p_room for update;
  if r.id is null or not coalesce(p.inventory_enabled,false) then raise exception 'room-unavailable'; end if;
  select * into b from public.bookings where user_id=auth.uid() and inventory_request_key=p_key;
  if b.id is not null then
    if (b.room_key,b.check_in,b.check_out,b.guests,b.payment_method) is distinct from (p_room::text,p_in,p_out,p_guests,p_method) then raise exception 'request-key-conflict'; end if;
    return b;
  end if;
  insert into public.bookings(user_id,hotel_place_id,hotel_name,room_key,room_name,price_per_night,
    check_in,check_out,nights,guests,total_price,guest_name,guest_phone,guest_email,payment_status,inventory_request_key,
    payment_method)
  values(auth.uid(),p.hotel_place_id,p.name,r.id::text,r.name,r.nightly_price,p_in,p_out,p_out-p_in,p_guests,p_total,
    btrim(p_name),nullif(btrim(p_phone),''),nullif(btrim(p_email),''),'pending',p_key,
    p_method) returning * into b;
  return b;
end $$;
revoke all on function public.reserve_partner_room(uuid,date,date,int,text,text,text,bigint,uuid,text) from public, anon;
grant execute on function public.reserve_partner_room(uuid,date,date,int,text,text,text,bigint,uuid,text) to authenticated;

-- A pay-at-hotel booking holds its room until the stay, not for 30 minutes.
create or replace function public.expire_unpaid_bookings() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.bookings set payment_status = 'cancelled', cancel_reason = 'expired', cancelled_at = now()
  where payment_status = 'pending' and payment_method = 'online' and created_at < now() - interval '30 minutes';
  get diagnostics n = row_count;
  -- Pay-at-hotel requests nobody confirmed by the check-in day are released.
  update public.bookings set payment_status = 'cancelled', cancel_reason = 'expired', cancelled_at = now()
  where payment_status = 'pending' and payment_method = 'at_property' and fulfillment_status = 'awaiting'
    and check_in < (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  return n;
end $$;
revoke all on function public.expire_unpaid_bookings() from public, anon, authenticated;

-- The hotel confirms a pay-at-hotel booking without a payment; the guest pays
-- on arrival, which the hotel records by checking them in. Turning one away
-- (rejected, no-show) closes it with nothing owed either way.
create or replace function public.manager_set_fulfillment(p_booking_id uuid, p_status text, p_note text default '')
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v public.bookings%rowtype;
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_at_property boolean;
begin
  select * into v from public.bookings where id = p_booking_id for update;
  if v.id is null then raise exception 'booking-not-found' using errcode = 'P0002'; end if;
  if not public.manages_hotel(v.hotel_place_id) then raise exception 'not-your-hotel' using errcode = '42501'; end if;
  if v.payment_status in ('cancelled', 'refunded', 'failed') then raise exception 'booking-closed' using errcode = '22023'; end if;
  v_at_property := v.payment_method = 'at_property';
  if not (
    (v.fulfillment_status = 'awaiting' and p_status in ('confirmed', 'rejected'))
    or (v.fulfillment_status = 'confirmed' and p_status in ('checked_in', 'no_show', 'rejected'))
    or (v.fulfillment_status = 'checked_in' and p_status = 'completed')
  ) then
    raise exception 'transition-not-allowed: % -> %', v.fulfillment_status, p_status using errcode = '22023';
  end if;
  if p_status = 'confirmed' and v.payment_status <> 'paid' and not v_at_property then raise exception 'not-paid-yet' using errcode = '22023'; end if;
  if p_status in ('checked_in', 'no_show') and v_today < v.check_in then raise exception 'before-check-in-date' using errcode = '22023'; end if;
  if p_status in ('rejected', 'no_show') and length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'note-required' using errcode = '22023'; end if;

  update public.bookings set
    fulfillment_status = p_status,
    hotel_note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), hotel_note),
    fulfillment_updated_at = now(),
    payment_status = case
      when not v_at_property then payment_status
      when p_status = 'checked_in' then 'paid'
      when p_status in ('rejected', 'no_show') then 'cancelled'
      else payment_status end,
    paid_at = case when v_at_property and p_status = 'checked_in' then now() else paid_at end,
    payment_provider = case when v_at_property and p_status = 'checked_in' then 'property' else payment_provider end,
    cancelled_at = case when v_at_property and p_status in ('rejected', 'no_show') then now() else cancelled_at end
  where id = p_booking_id;
  perform public.admin_log('hotel.' || p_status, 'bookings', p_booking_id::text,
    jsonb_build_object('from', v.fulfillment_status, 'to', p_status, 'note', btrim(coalesce(p_note, '')), 'hotel_place_id', v.hotel_place_id,
      'hotel_name', v.hotel_name, 'payment_method', v.payment_method));
  return p_status;
end;
$$;
revoke all on function public.manager_set_fulfillment(uuid, text, text) from public, anon;
grant execute on function public.manager_set_fulfillment(uuid, text, text) to authenticated;

-- Cancelling: a pay-at-hotel booking costs the guest nothing to cancel before
-- the stay (FoodTrip holds no card to charge), and is closed at once.
create or replace function public.booking_refund_quote(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  b public.bookings; v_policy text; v_days int; v_pct int; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_later boolean;
begin
  select * into b from public.bookings where id = p_booking;
  if b.id is null or b.user_id <> auth.uid() then raise exception 'not-your-booking' using errcode = '42501'; end if;
  select coalesce(cancellation_policy, 'flexible') into v_policy from public.properties where hotel_place_id = b.hotel_place_id;
  v_policy := coalesce(v_policy, 'flexible');
  v_days := b.check_in - v_today;
  v_later := b.payment_method = 'at_property';
  v_pct := case
    when v_later then 0
    when v_policy = 'flexible' and v_days >= 1 then 100
    when v_policy = 'moderate' and v_days >= 5 then 100
    when v_policy = 'strict' and v_days >= 7 then 50
    else 0 end;
  return jsonb_build_object(
    'can_cancel', ((b.payment_status = 'paid' and not v_later) or (b.payment_status = 'pending' and v_later))
      and b.fulfillment_status in ('awaiting', 'confirmed') and v_days >= 0,
    'policy', v_policy, 'days_before', v_days, 'refund_pct', v_pct,
    'pay_at_property', v_later,
    'demo', coalesce(b.payment_txn_ref, '') = 'DEMO',
    'refund_amount', case when v_later or coalesce(b.payment_txn_ref, '') = 'DEMO' then 0 else round(b.total_price * v_pct / 100.0) end,
    'total', b.total_price);
end $$;
revoke all on function public.booking_refund_quote(uuid) from public, anon;
grant execute on function public.booking_refund_quote(uuid) to authenticated;

create or replace function public.guest_cancel_booking(p_booking uuid, p_reason text, p_bank text default null, p_account text default null, p_holder text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb; v_refund bigint; v_later boolean;
begin
  perform 1 from public.bookings where id = p_booking for update;
  q := public.booking_refund_quote(p_booking);
  if not (q->>'can_cancel')::boolean then raise exception 'cannot-cancel' using errcode = '22023'; end if;
  v_refund := (q->>'refund_amount')::bigint;
  v_later := (q->>'pay_at_property')::boolean;
  if v_refund > 0 and (char_length(btrim(coalesce(p_bank, ''))) < 2 or coalesce(p_account, '') !~ '^[0-9]{6,20}$' or char_length(btrim(coalesce(p_holder, ''))) < 2) then
    raise exception 'refund-account-required' using errcode = '22023';
  end if;
  update public.bookings set
    fulfillment_status = 'guest_cancelled', fulfillment_updated_at = now(), cancelled_at = now(),
    payment_status = case when v_later then 'cancelled' else payment_status end,
    cancel_reason = left(nullif(btrim(coalesce(p_reason, '')), ''), 500),
    refund_amount = v_refund, refund_status = case when v_refund > 0 then 'pending' else 'none' end,
    refund_bank = case when v_refund > 0 then btrim(p_bank) end,
    refund_account = case when v_refund > 0 then p_account end,
    refund_holder = case when v_refund > 0 then upper(btrim(p_holder)) end
  where id = p_booking;
  perform public.admin_log('booking.guest_cancelled', 'bookings', p_booking::text, jsonb_build_object('refund', v_refund, 'policy', q->>'policy', 'pay_at_property', v_later));
  return q;
end $$;
revoke all on function public.guest_cancel_booking(uuid, text, text, text, text) from public, anon;
grant execute on function public.guest_cancel_booking(uuid, text, text, text, text) to authenticated;

-- A pay-at-hotel booking is news for the hotel the moment it is made.
create or replace function public.bookings_notify_at_property() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_when text := to_char(new.check_in, 'DD/MM') || ' → ' || to_char(new.check_out, 'DD/MM');
begin
  if new.payment_method = 'at_property' then
    perform public.notify(new.user_id, 'booking.requested', 'Đã gửi đặt phòng — thanh toán tại khách sạn',
      new.hotel_name || ' · ' || new.room_name || ' · ' || v_when || ' · ' || public.vnd(new.total_price) || '. Khách sạn sẽ xác nhận sớm; bạn trả tiền khi nhận phòng.', '/bookings', new.id::text);
    perform public.notify_property(new.hotel_place_id, 'booking.new', 'Đơn mới — khách trả tại khách sạn, cần xác nhận',
      new.guest_name || ' · ' || new.room_name || ' · ' || v_when || ' · thu ' || public.vnd(new.total_price) || ' khi nhận phòng', new.id::text);
  end if;
  return null;
end $$;
revoke all on function public.bookings_notify_at_property() from public, anon, authenticated;
drop trigger if exists bookings_notify_at_property on public.bookings;
create trigger bookings_notify_at_property after insert on public.bookings for each row execute function public.bookings_notify_at_property();

-- A transfer for a pay-at-hotel booking is recorded, never applied: FoodTrip
-- is not holding that stay's money. Otherwise as in 20261119090000.
create or replace function public.apply_sepay_transfer(p_tx jsonb,p_expected_account text,p_mock boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_id bigint; v_amount bigint; v_code text; v_account text; v_provider text;
  b public.bookings; r public.tour_reservations; existing public.payment_transactions; v_outcome text; v_received bigint;
begin
  if p_mock is null then raise exception 'invalid-transaction'; end if;
  v_id:=(p_tx->>'id')::bigint;
  v_amount:=round((p_tx->>'transferAmount')::numeric)::bigint;
  if v_id is null or (not p_mock and v_id<=0) or (p_mock and v_id>=0) or v_amount is null
    or v_amount<0 or v_amount>100000000000 then raise exception 'invalid-transaction'; end if;
  v_provider:=case when p_mock then 'sepay-mock' else 'sepay' end;
  v_code:=substring(upper(coalesce(p_tx->>'code','')||' '||coalesce(p_tx->>'content','')||' '||coalesce(p_tx->>'description','')) from 'FT[A-Z0-9]{10}');
  v_account:=case when nullif(p_tx->>'subAccount','') is not null and p_tx->>'subAccount'=p_expected_account
                  then p_tx->>'subAccount' else p_tx->>'accountNumber' end;
  perform pg_advisory_xact_lock(v_id);
  select * into existing from public.payment_transactions where id=v_id;
  if existing.id is not null then
    if existing.provider<>v_provider then raise exception 'transaction-id-conflict'; end if;
    return jsonb_build_object('success',true,'duplicate',true,'outcome',existing.outcome,'transactionId',v_id);
  end if;

  if p_tx->>'transferType' is distinct from 'in' then v_outcome:='outgoing';
  elsif p_expected_account is null or v_account is distinct from p_expected_account then v_outcome:='wrong-account';
  elsif v_code is null then v_outcome:='no-booking';
  else
    select * into b from public.bookings where payment_code=v_code for update;
    if b.id is null then
      select * into r from public.tour_reservations where payment_code=v_code for update;
    end if;
    if b.id is not null then
      if b.payment_method='at_property' then v_outcome:='pay-at-property';
      elsif b.payment_status<>'pending' then v_outcome:='not-pending';
      elsif not p_mock and exists(select 1 from public.payment_transactions where booking_id=b.id and provider='sepay-mock')
        then v_outcome:='mock-booking';
      else
        select coalesce(sum(amount),0)+v_amount into v_received from public.payment_transactions
          where booking_id=b.id and provider=v_provider and outcome='underpaid';
        v_outcome:=case when v_received<b.total_price then 'underpaid' else 'paid' end;
        if v_outcome='paid' then
          update public.bookings set payment_status='paid',payment_provider='sepay',
            payment_txn_ref=case when p_mock then 'DEMO' else 'SEPAY-'||v_id end,
            paid_at=coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,now()) where id=b.id;
          update public.payment_transactions set outcome='paid-partial'
            where booking_id=b.id and provider=v_provider and outcome='underpaid';
        end if;
      end if;
    elsif r.id is not null then
      if r.status<>'confirmed' or r.payment_status<>'unpaid' then v_outcome:='not-pending';
      elsif not coalesce(private.tour_payment_allowed(r.id), false) then v_outcome:='offline-tour';
      else
        select coalesce(sum(amount),0)+v_amount into v_received from public.payment_transactions
          where reservation_id=r.id and provider=v_provider and outcome='underpaid';
        v_outcome:=case when v_received<r.total_price then 'underpaid' else 'paid' end;
        if v_outcome='paid' then
          update public.tour_reservations set payment_status='paid',
            payment_txn_ref=case when p_mock then 'DEMO' else 'SEPAY-'||v_id end,
            paid_at=coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,now()) where id=r.id;
          update public.payment_transactions set outcome='paid-partial'
            where reservation_id=r.id and provider=v_provider and outcome='underpaid';
        end if;
      end if;
    else
      v_outcome:='no-booking';
    end if;
  end if;
  insert into public.payment_transactions(id,provider,booking_id,reservation_id,payment_code,amount,content,reference_code,
    account_number,gateway,transaction_date,raw,outcome)
    values(v_id,v_provider,b.id,r.id,v_code,v_amount,left(p_tx->>'content',2000),left(p_tx->>'referenceCode',200),
      v_account,left(p_tx->>'gateway',100),coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,now()),p_tx,v_outcome);
  return jsonb_build_object('success',true,'outcome',v_outcome,'transactionId',v_id,'mock',p_mock,
    'kind',case when b.id is not null then 'booking' when r.id is not null then 'tour' end);
end $$;
revoke all on function public.apply_sepay_transfer(jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.apply_sepay_transfer(jsonb,text,boolean) to service_role;

-- Reminders: a pay-at-hotel stay is reminded too, with what to bring; and a
-- pay-at-hotel request still unconfirmed after 12 hours nudges the hotel.
create or replace function public.send_daily_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare v_tomorrow date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1; b record;
begin
  for b in select * from public.bookings where check_in = v_tomorrow and fulfillment_status in ('awaiting', 'confirmed')
    and (payment_status = 'paid' or (payment_status = 'pending' and payment_method = 'at_property'))
    and not exists (select 1 from public.notifications n where n.kind = 'reminder.stay' and n.ref = bookings.id::text) loop
    perform public.notify(b.user_id, 'reminder.stay', 'Ngày mai nhận phòng: ' || b.hotel_name, b.room_name || ' · nhận phòng ' || to_char(b.check_in, 'DD/MM') || '. Mã đơn ' || b.payment_code ||
      case when b.payment_method = 'at_property' then '. Thanh toán ' || public.vnd(b.total_price) || ' tại khách sạn khi nhận phòng.' else '.' end, '/bookings', b.id::text);
  end loop;
  for b in select r.*, t.title, d.starts_at, t.meeting_point from public.tour_reservations r join public.tour_departures d on d.id = r.departure_id join public.tours t on t.id = d.tour_id
    where r.status = 'confirmed' and (d.starts_at at time zone 'Asia/Ho_Chi_Minh')::date = v_tomorrow
    and not exists (select 1 from public.notifications n where n.kind = 'reminder.tour' and n.ref = r.id::text) loop
    perform public.notify(b.user_id, 'reminder.tour', 'Ngày mai đi tour: ' || b.title, to_char(b.starts_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') || ' tại ' || b.meeting_point || ' · ' || b.seats || ' người' ||
      case when b.payment_status = 'unpaid' and b.payment_method = 'direct' then '. Thanh toán ' || public.vnd(b.total_price) || ' trực tiếp cho đơn vị tour.' else '.' end, '/bookings#tours', b.id::text);
  end loop;
  for b in select * from public.bookings where fulfillment_status = 'awaiting'
    and ((payment_status = 'paid' and paid_at < now() - interval '12 hours')
      or (payment_status = 'pending' and payment_method = 'at_property' and created_at < now() - interval '12 hours'))
    and not exists (select 1 from public.notifications n where n.kind = 'reminder.confirm' and n.ref = bookings.id::text) loop
    perform public.notify_property(b.hotel_place_id, 'reminder.confirm', 'Còn đơn chờ xác nhận hơn 12 giờ', b.guest_name || ' · ' || to_char(b.check_in, 'DD/MM') ||
      case when b.payment_method = 'at_property' then '. Khách trả tại khách sạn — hãy xác nhận hoặc từ chối.' else '. Khách đã thanh toán — hãy xác nhận hoặc từ chối.' end, b.id::text);
  end loop;
end $$;
revoke all on function public.send_daily_reminders() from public, anon, authenticated;

-- ───────────────────────────────────────────────────────── Stay settlements

-- Settleable stays now include those paid at the hotel: the property keeps
-- that money and owes the commission on it.
create or replace function public.stay_settleable(p_property uuid, p_until date) returns setof public.bookings
language plpgsql stable security definer set search_path = '' as $$
declare r public.bookings;
begin
  for r in
    select b.* from public.bookings b join public.properties p on p.hotel_place_id = b.hotel_place_id
    where p.id = p_property and b.payment_status = 'paid' and b.settlement_id is null and b.check_out <= p_until
      and coalesce(b.payment_txn_ref, '') <> 'DEMO'
      and (b.fulfillment_status in ('completed', 'no_show')
        or (b.fulfillment_status = 'guest_cancelled' and b.refund_status <> 'pending' and b.total_price > b.refund_amount))
  loop
    r.total_price := r.total_price - r.refund_amount;
    return next r;
  end loop;
end $$;
revoke all on function public.stay_settleable(uuid, date) from public, anon, authenticated;

create or replace function public.admin_create_settlement(p_kind text, p_target uuid, p_until date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_pct numeric; v_count int; v_gross bigint; v_paid bigint := 0; v_commission bigint;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  if p_kind not in ('stay', 'tour') then raise exception 'invalid-kind' using errcode = '22023'; end if;
  if p_until is null or p_until > (now() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'invalid-dates' using errcode = '22023'; end if;
  v_pct := public.partner_commission_pct(p_kind, p_target);
  if p_kind = 'stay' then
    select count(*), coalesce(sum(total_price), 0), coalesce(sum(total_price) filter (where payment_method = 'online'), 0)
      into v_count, v_gross, v_paid from public.stay_settleable(p_target, p_until);
  else
    select count(*), coalesce(sum(total_price), 0), coalesce(sum(total_price) filter (where payment_status = 'paid'), 0)
      into v_count, v_gross, v_paid from public.tour_settleable(p_target, p_until);
  end if;
  if v_count = 0 then raise exception 'nothing-to-settle' using errcode = '22023'; end if;
  v_commission := round(v_gross * v_pct / 100);
  insert into public.settlements (kind, property_id, operator_id, period_end, item_count, gross, commission_pct, commission, net, created_by)
    values (p_kind, case when p_kind = 'stay' then p_target end, case when p_kind = 'tour' then p_target end, p_until,
      v_count, v_gross, v_pct, v_commission, v_paid - v_commission, auth.uid())
    returning id into v_id;
  if p_kind = 'stay' then
    update public.bookings set settlement_id = v_id where id in (select id from public.stay_settleable(p_target, p_until));
  else
    update public.tour_reservations set settlement_id = v_id where id in (select id from public.tour_settleable(p_target, p_until));
  end if;
  perform public.admin_log('settlement.created', 'settlements', v_id::text, jsonb_build_object('kind', p_kind, 'items', v_count, 'gross', v_gross, 'paid_through_foodtrip', v_paid));
  return v_id;
end $$;
revoke all on function public.admin_create_settlement(text, uuid, date) from public, anon;
grant execute on function public.admin_create_settlement(text, uuid, date) to authenticated;

create or replace function public.admin_settlement_candidates() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  return jsonb_build_object(
    'stays', coalesce((select jsonb_agg(x order by (x->>'gross')::bigint desc) from (
      select jsonb_build_object('property_id', p.id, 'name', p.name, 'pct', pct, 'count', count(b.id), 'gross', sum(b.total_price),
        'paid', coalesce(sum(b.total_price) filter (where b.payment_method = 'online'), 0),
        'commission', round(sum(b.total_price) * pct / 100),
        'net', coalesce(sum(b.total_price) filter (where b.payment_method = 'online'), 0) - round(sum(b.total_price) * pct / 100),
        'bank', (select jsonb_build_object('bank_name', x.bank_name, 'account_number', x.account_number, 'account_holder', x.account_holder)
                 from public.property_payouts x where x.property_id = p.id)) as x
      from public.properties p cross join lateral (select public.partner_commission_pct('stay', p.id) as pct) c
      join lateral public.stay_settleable(p.id, v_today) b on true
      group by p.id, p.name, pct) s), '[]'::jsonb),
    'tours', coalesce((select jsonb_agg(x order by (x->>'gross')::bigint desc) from (
      select jsonb_build_object('operator_id', o.id, 'name', o.name, 'pct', pct, 'count', count(r.id), 'gross', sum(r.total_price),
        'paid', coalesce(sum(r.total_price) filter (where r.payment_status = 'paid'), 0),
        'commission', round(sum(r.total_price) * pct / 100),
        'net', coalesce(sum(r.total_price) filter (where r.payment_status = 'paid'), 0) - round(sum(r.total_price) * pct / 100),
        'bank', (select jsonb_build_object('bank_name', x.bank_name, 'account_number', x.account_number, 'account_holder', x.account_holder)
                 from public.tour_operator_payouts x where x.operator_id = o.id)) as x
      from public.tour_operators o cross join lateral (select public.partner_commission_pct('tour', o.id) as pct) c
      join lateral public.tour_settleable(o.id, v_today) r on true
      group by o.id, o.name, pct) s), '[]'::jsonb));
end $$;
revoke all on function public.admin_settlement_candidates() from public, anon;
grant execute on function public.admin_settlement_candidates() to authenticated;

create or replace function public.property_statement(p_property uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_pct numeric; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; r jsonb;
begin
  if not (public.is_admin() or exists (select 1 from public.property_managers where property_id = p_property and user_id = auth.uid() and role = 'owner')) then
    raise exception 'owners-only' using errcode = '42501';
  end if;
  v_pct := public.partner_commission_pct('stay', p_property);
  select jsonb_build_object(
    'commission_pct', v_pct,
    'payment', (select jsonb_build_object('online', p.pay_online, 'at_property', p.pay_at_property) from public.properties p where p.id = p_property),
    'unsettled', (select jsonb_build_object('count', count(*), 'gross', coalesce(sum(total_price), 0),
        'paid', coalesce(sum(total_price) filter (where payment_method = 'online'), 0),
        'commission', coalesce(round(sum(total_price) * v_pct / 100), 0),
        'net', coalesce(sum(total_price) filter (where payment_method = 'online'), 0) - coalesce(round(sum(total_price) * v_pct / 100), 0))
      from public.stay_settleable(p_property, v_today)),
    'upcoming', (select jsonb_build_object('count', count(*), 'gross', coalesce(sum(b.total_price), 0),
        'at_property', count(*) filter (where b.payment_method = 'at_property'))
      from public.bookings b join public.properties p on p.hotel_place_id = b.hotel_place_id
      where p.id = p_property and b.fulfillment_status in ('awaiting', 'confirmed', 'checked_in')
        and (b.payment_status = 'paid' or (b.payment_status = 'pending' and b.payment_method = 'at_property'))
        and coalesce(b.payment_txn_ref, '') <> 'DEMO'),
    'demo', (select count(*) from public.bookings b join public.properties p on p.hotel_place_id = b.hotel_place_id
      where p.id = p_property and b.payment_txn_ref = 'DEMO'),
    'months', coalesce((select jsonb_agg(m order by m->>'month' desc) from (
        select jsonb_build_object('month', to_char(b.check_out, 'YYYY-MM'), 'count', count(*), 'gross', sum(b.total_price),
          'commission', round(sum(b.total_price) * v_pct / 100)) as m
        from public.bookings b join public.properties p on p.hotel_place_id = b.hotel_place_id
        where p.id = p_property and b.payment_status = 'paid' and b.fulfillment_status in ('completed', 'no_show')
          and coalesce(b.payment_txn_ref, '') <> 'DEMO'
        group by to_char(b.check_out, 'YYYY-MM') order by 1 desc limit 12) x), '[]'::jsonb),
    'settlements', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc) from (select * from public.settlements where property_id = p_property order by created_at desc limit 24) s), '[]'::jsonb))
  into r;
  return r;
end $$;

-- A settlement's notice says which way the money goes.
create or replace function public.settlements_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_hotel text;
begin
  if new.kind = 'stay' then
    select hotel_place_id into v_hotel from public.properties where id = new.property_id;
    if tg_op = 'INSERT' then
      if new.net >= 0 then
        perform public.notify_property(v_hotel, 'settlement.created', 'Kỳ đối soát mới: ' || public.vnd(new.net),
          new.item_count || ' đơn đến ' || to_char(new.period_end, 'DD/MM/YYYY') || '. FoodTrip sẽ chuyển ' || public.vnd(new.net) || ' vào tài khoản của bạn.', new.id::text);
      else
        perform public.notify_property(v_hotel, 'settlement.created', 'Kỳ đối soát hoa hồng: ' || public.vnd(-new.net),
          new.item_count || ' đơn đến ' || to_char(new.period_end, 'DD/MM/YYYY') || '. Khách đã trả tại khách sạn; vui lòng chuyển hoa hồng cho FoodTrip trong 7 ngày.', new.id::text);
      end if;
    elsif new.status = 'paid' and old.status = 'pending' then
      if new.net >= 0 then
        perform public.notify_property(v_hotel, 'settlement.paid', 'FoodTrip đã chuyển ' || public.vnd(new.net), 'Mã giao dịch: ' || coalesce(new.reference, '—') || '.', new.id::text);
      else
        perform public.notify_property(v_hotel, 'settlement.paid', 'Đã ghi nhận thanh toán hoa hồng', 'Mã giao dịch: ' || coalesce(new.reference, '—') || '.', new.id::text);
      end if;
    end if;
  else
    if tg_op = 'INSERT' then
      if new.net >= 0 then
        perform public.notify_operator(new.operator_id, 'settlement.created', 'Kỳ đối soát mới: ' || public.vnd(new.net),
          new.item_count || ' đơn đến ' || to_char(new.period_end, 'DD/MM/YYYY') || '. FoodTrip sẽ chuyển ' || public.vnd(new.net) || ' vào tài khoản của bạn.', '/partner/tours?tab=money', new.id::text);
      else
        perform public.notify_operator(new.operator_id, 'settlement.created', 'Kỳ đối soát hoa hồng: ' || public.vnd(-new.net),
          new.item_count || ' đơn đến ' || to_char(new.period_end, 'DD/MM/YYYY') || '. Vui lòng thanh toán trong 7 ngày.', '/partner/tours?tab=money', new.id::text);
      end if;
    elsif new.status = 'paid' and old.status = 'pending' then
      perform public.notify_operator(new.operator_id, 'settlement.paid',
        case when new.net >= 0 then 'FoodTrip đã chuyển ' || public.vnd(new.net) else 'Đã ghi nhận thanh toán hoa hồng' end,
        'Mã giao dịch: ' || coalesce(new.reference, '—') || '.', '/partner/tours?tab=money', new.id::text);
    end if;
  end if;
  return null;
end $$;
revoke all on function public.settlements_notify() from public, anon, authenticated;

-- ───────────────────────────────────────────────────────── Tours

-- How the traveller chose to pay. Null (reservations made before this, or
-- before choosing) follows the operator: online when it collects online.
alter table public.tour_reservations add column if not exists payment_method text;
alter table public.tour_reservations drop constraint if exists tour_reservations_payment_method_check;
alter table public.tour_reservations add constraint tour_reservations_payment_method_check check (payment_method is null or payment_method in ('online', 'direct'));

-- Guard against a traveller writing it directly: only tour_choose_payment sets it.
create or replace function public.tour_reservations_guard_payment_method() returns trigger
language plpgsql as $$
begin
  if public.bookings_is_client_request() and new.payment_method is distinct from (case when tg_op = 'UPDATE' then old.payment_method end) then
    raise exception 'payment-method-via-rpc' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.tour_reservations_guard_payment_method() from public, anon, authenticated;
drop trigger if exists tour_reservations_guard_payment_method on public.tour_reservations;
create trigger tour_reservations_guard_payment_method before insert or update of payment_method on public.tour_reservations
  for each row execute function public.tour_reservations_guard_payment_method();

-- The traveller picks (or changes) how to pay while nothing has been paid.
create or replace function public.tour_choose_payment(p_reservation uuid, p_method text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.tour_reservations; v_operator uuid; v_options jsonb;
begin
  select * into r from public.tour_reservations where id = p_reservation for update;
  if r.id is null or r.user_id is distinct from auth.uid() then raise exception 'not-your-booking' using errcode = '42501'; end if;
  if r.status not in ('requested', 'confirmed') or r.payment_status <> 'unpaid' then raise exception 'payment-locked' using errcode = '22023'; end if;
  select t.operator_id into v_operator from public.tour_departures d join public.tours t on t.id = d.tour_id where d.id = r.departure_id;
  v_options := public.tour_payment_options(v_operator);
  if coalesce(p_method, '') not in ('online', 'direct') or not coalesce((v_options->>p_method)::boolean, false) then
    raise exception 'payment-method-unavailable' using errcode = '22023';
  end if;
  update public.tour_reservations set payment_method = p_method where id = r.id;
  return v_options || jsonb_build_object('method', p_method);
end $$;
revoke all on function public.tour_choose_payment(uuid, text) from public, anon;
grant execute on function public.tour_choose_payment(uuid, text) to authenticated;

-- Paying online through FoodTrip needs both: the operator collects online and
-- the traveller did not choose to pay the operator.
create or replace function private.tour_payment_allowed(p_reservation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(r.payment_method, 'online') = 'online' and coalesce((public.tour_payment_options(t.operator_id)->>'online')::boolean, false)
  from public.tour_reservations r join public.tour_departures d on d.id = r.departure_id join public.tours t on t.id = d.tour_id
  where r.id = p_reservation
$$;
revoke all on function private.tour_payment_allowed(uuid) from public, anon, authenticated;

-- The traveller's list says how each reservation is paid and what can change.
create or replace function public.tour_my_reservations() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(q),'[]'::jsonb) from (
    select b.*, d.tour_id,
      coalesce(nullif(b.tour_snapshot->>'title',''),t.title) as title,
      coalesce(nullif(b.tour_snapshot->>'meeting_point',''),t.meeting_point) as meeting_point,
      coalesce(nullif(b.tour_snapshot->>'operator_name',''),o.name) as operator_name,
      coalesce(nullif(b.tour_snapshot->'departure'->>'starts_at','')::timestamptz,d.starts_at) as starts_at,
      coalesce(nullif(b.tour_snapshot->'departure'->>'ends_at','')::timestamptz,d.ends_at) as ends_at,
      coalesce(b.payment_method,'online')='online' and coalesce((opts->>'online')::boolean,false) as online_payment,
      opts as payment_options
    from public.tour_reservations b join public.tour_departures d on d.id=b.departure_id
    join public.tours t on t.id=d.tour_id join public.tour_operators o on o.id=t.operator_id
    cross join lateral (select public.tour_payment_options(o.id) as opts) x
    where b.user_id=auth.uid() order by b.created_at desc limit 200
  ) q
$$;
revoke all on function public.tour_my_reservations() from public, anon;
grant execute on function public.tour_my_reservations() to authenticated;

-- The confirmation says how to pay.
create or replace function public.tour_reservations_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text; v_start timestamptz; v_operator uuid; v_when text; v_online boolean;
begin
  select t.title, d.starts_at, t.operator_id into v_title, v_start, v_operator
  from public.tour_departures d join public.tours t on t.id = d.tour_id where d.id = new.departure_id;
  v_when := to_char(v_start at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM');
  if tg_op = 'INSERT' then
    perform public.notify_operator(v_operator, 'tour.requested', 'Yêu cầu giữ chỗ mới',
      new.guest_name || ' · ' || new.seats || ' người · ' || v_title || ' · ' || v_when, '/partner/tours?tab=reservations', new.id::text);
    return null;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'confirmed' then
      v_online := coalesce(private.tour_payment_allowed(new.id), false);
      perform public.notify(new.user_id, 'tour.confirmed', 'Đơn vị tour đã xác nhận chỗ',
        v_title || ' · ' || v_when || ' · ' || new.seats || ' người. ' ||
        case when v_online then 'Thanh toán bằng chuyển khoản QR trong mục Đặt chỗ của tôi.'
             else 'Thanh toán ' || public.vnd(new.total_price) || ' trực tiếp cho đơn vị tour.' end, '/bookings#tours', new.id::text);
    elsif new.status = 'cancelled' then
      if auth.uid() is not null and auth.uid() = new.user_id then
        perform public.notify_operator(v_operator, 'tour.cancelled_by_guest', 'Khách huỷ yêu cầu giữ chỗ',
          new.guest_name || ' · ' || v_title || ' · ' || v_when || '. Chỗ đã được trả lại.', '/partner/tours?tab=reservations', new.id::text);
      else
        perform public.notify(new.user_id, 'tour.cancelled', 'Yêu cầu giữ chỗ tour đã bị huỷ',
          v_title || ' · ' || v_when || coalesce('. ' || nullif(new.note, ''), '') || '.', '/bookings#tours', new.id::text);
      end if;
    end if;
  end if;
  return null;
end $$;
revoke all on function public.tour_reservations_notify() from public, anon, authenticated;

-- The catalog says how each departure may be paid, so the traveller chooses when reserving.
create or replace function public.tour_catalog() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(q) || private.review_summary('tour', q.tour_id::text)), '[]'::jsonb) from (
    select d.id, t.id as tour_id, d.starts_at, d.ends_at, d.price, d.capacity, t.title, t.description, t.destination, t.meeting_point,
      o.name as operator_name, t.summary, coalesce(t.cover_url, t.gallery[1]) as cover_url, t.highlights[1:3] as highlights, t.transport,
      public.tour_seats_left(d.id) as available, public.tour_pricing_json(t.id) as pricing,
      public.tour_payment_options(o.id) as payment
    from public.tour_departures d join public.tours t on t.id = d.tour_id join public.tour_operators o on o.id = t.operator_id
    where d.status = 'open' and d.starts_at > now() and t.published and o.status = 'approved' order by d.starts_at limit 500
  ) q
$$;

notify pgrst, 'reload schema';
commit;
