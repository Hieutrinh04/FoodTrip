-- Bus tickets sold on FoodTrip by partner bus operators, booked like a room:
-- pick a departure, pick seats on the coach's seat map, pay now by QR (the
-- seats are held for 15 minutes) or pay the operator on boarding; cancel with
-- a refund inside the route's free-cancellation window; FoodTrip settles with
-- the operator less its commission.
--
-- Everything goes through security definer functions: the tables have row
-- level security on and no policies, so nothing is read or written directly.
-- A seat is taken by inserting (trip, seat) into bus_ticket_seats, whose
-- primary key makes two travellers racing for one seat impossible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

-- ───────────────────────────────────────────────────────── Tables

create table public.bus_operators (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references auth.users (id),
  name text not null check (char_length(btrim(name)) between 2 and 200),
  phone text not null check (char_length(regexp_replace(phone, '\D', '', 'g')) between 9 and 15),
  address text not null check (char_length(btrim(address)) between 5 and 500),
  license_no text check (license_no is null or char_length(license_no) <= 100),
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  review_note text not null default '' check (char_length(review_note) <= 2000),
  commission_pct numeric(4, 2) not null default 10 check (commission_pct between 0 and 50),
  pay_online boolean not null default true,
  pay_direct boolean not null default true,
  payout_bank text check (payout_bank is null or char_length(payout_bank) <= 100),
  payout_account text check (payout_account is null or payout_account ~ '^[0-9]{6,20}$'),
  payout_holder text check (payout_holder is null or char_length(payout_holder) <= 150),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (pay_online or pay_direct)
);
create unique index bus_operators_one_pending on public.bus_operators (applicant_id) where status = 'pending';

create table public.bus_members (
  operator_id uuid not null references public.bus_operators (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (operator_id, user_id)
);
create index bus_members_user_idx on public.bus_members (user_id);

-- A coach and its seat map: {"decks": n, "rows": n, "cols": n, "seats": [{"code","deck","row","col"}]}.
create table public.bus_vehicles (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references public.bus_operators (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  kind text not null check (kind in ('seat', 'sleeper', 'limousine', 'cabin')),
  layout jsonb not null,
  seat_count int not null check (seat_count between 1 and 80),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index bus_vehicles_operator_idx on public.bus_vehicles (operator_id);

-- Stops use 12Go's place slugs (src/lib/gettingThere.js GROUND_STOPS), so a
-- route lines up with the itinerary's "getting there" search.
create table public.bus_routes (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references public.bus_operators (id) on delete cascade,
  from_stop text not null check (from_stop ~ '^[a-z0-9-]{2,60}$'),
  from_name text not null check (char_length(btrim(from_name)) between 2 and 100),
  to_stop text not null check (to_stop ~ '^[a-z0-9-]{2,60}$'),
  to_name text not null check (char_length(btrim(to_name)) between 2 and 100),
  pickup text not null check (char_length(btrim(pickup)) between 5 and 300),
  dropoff text not null check (char_length(btrim(dropoff)) between 5 and 300),
  duration_minutes int not null check (duration_minutes between 30 and 2880),
  free_cancel_hours int not null default 24 check (free_cancel_hours between 0 and 168),
  note text not null default '' check (char_length(note) <= 1000),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  check (from_stop <> to_stop)
);
create index bus_routes_stops_idx on public.bus_routes (from_stop, to_stop) where published;

create table public.bus_trips (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.bus_routes (id) on delete cascade,
  vehicle_id uuid not null references public.bus_vehicles (id),
  departs_at timestamptz not null,
  price bigint not null check (price between 10000 and 10000000),
  -- The seat map as it was when the trip was scheduled: editing the coach
  -- later never moves a seat someone already holds.
  layout jsonb not null,
  seat_count int not null check (seat_count between 1 and 80),
  status text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (route_id, departs_at)
);
create index bus_trips_departs_idx on public.bus_trips (departs_at) where status = 'open';

create table public.bus_settlements (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references public.bus_operators (id),
  period_end date not null,
  item_count int not null check (item_count > 0),
  gross bigint not null check (gross >= 0),
  commission_pct numeric(4, 2) not null,
  commission bigint not null check (commission >= 0),
  net bigint not null,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  reference text check (reference is null or char_length(reference) <= 200),
  paid_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index bus_settlements_operator_idx on public.bus_settlements (operator_id, created_at desc);

create table public.bus_tickets (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.bus_trips (id),
  user_id uuid not null references auth.users (id),
  request_key uuid not null,
  seats text[] not null check (cardinality(seats) between 1 and 10),
  passenger_name text not null check (char_length(btrim(passenger_name)) between 2 and 150),
  phone text not null check (char_length(regexp_replace(phone, '\D', '', 'g')) between 9 and 15),
  total_price bigint not null check (total_price > 0),
  payment_method text not null check (payment_method in ('online', 'direct')),
  -- held: waiting for the transfer, seats held until hold_until.
  -- confirmed: paid online, or paying the operator on boarding.
  status text not null check (status in ('held', 'confirmed', 'cancelled', 'expired', 'boarded', 'no_show')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid', 'refund_pending', 'refunded')),
  payment_code text not null unique,
  payment_txn_ref text,
  hold_until timestamptz,
  paid_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 500),
  refund_amount bigint not null default 0 check (refund_amount >= 0),
  refund_bank text, refund_account text, refund_holder text,
  refund_reference text, refunded_at timestamptz,
  settlement_id uuid references public.bus_settlements (id),
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, request_key)
);
create index bus_tickets_trip_idx on public.bus_tickets (trip_id);
create index bus_tickets_user_idx on public.bus_tickets (user_id, created_at desc);
create index bus_tickets_held_idx on public.bus_tickets (hold_until) where status = 'held';

create table public.bus_ticket_seats (
  trip_id uuid not null references public.bus_trips (id) on delete cascade,
  seat_code text not null,
  ticket_id uuid not null references public.bus_tickets (id) on delete cascade,
  primary key (trip_id, seat_code)
);
create index bus_ticket_seats_ticket_idx on public.bus_ticket_seats (ticket_id);

alter table public.payment_transactions add column if not exists bus_ticket_id uuid references public.bus_tickets (id) on delete set null;
create index if not exists payment_transactions_bus_ticket_idx on public.payment_transactions (bus_ticket_id);

do $$
declare t text;
begin
  foreach t in array array['bus_operators', 'bus_members', 'bus_vehicles', 'bus_routes', 'bus_trips', 'bus_settlements', 'bus_tickets', 'bus_ticket_seats'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Payment codes are unique across rooms, tours and bus tickets.
create or replace function private.new_payment_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v_code text;
begin
  loop
    v_code := 'FT' || upper(substr(md5(gen_random_uuid()::text), 1, 10));
    exit when not exists (select 1 from public.bookings where payment_code = v_code)
          and not exists (select 1 from public.tour_reservations where payment_code = v_code)
          and not exists (select 1 from public.bus_tickets where payment_code = v_code);
  end loop;
  return v_code;
end $$;
alter table public.bus_tickets alter column payment_code set default private.new_payment_code();

-- ───────────────────────────────────────────────────────── Helpers

-- 'owner' | 'staff' for a member of an approved operator, else null.
create function private.bus_role(p_operator uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.bus_members m join public.bus_operators o on o.id = m.operator_id
  where m.operator_id = p_operator and m.user_id = auth.uid() and o.status = 'approved'
$$;

create function private.bus_require(p_operator uuid, p_owner boolean default false) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_role text := private.bus_role(p_operator);
begin
  if v_role is null or (p_owner and v_role <> 'owner') then
    raise exception '%', case when p_owner and v_role is not null then 'owners-only' else 'not-your-operator' end using errcode = '42501';
  end if;
end $$;

-- A seat map is valid when every seat has a short unique code and its own cell.
create function private.bus_layout_seats(p_layout jsonb) returns int
language plpgsql immutable set search_path = '' as $$
declare v_decks int; v_rows int; v_cols int; v_count int; v_codes int; v_cells int; v_bad int;
begin
  if jsonb_typeof(p_layout) <> 'object' or jsonb_typeof(p_layout->'seats') <> 'array' then raise exception 'invalid-layout' using errcode = '22023'; end if;
  v_decks := (p_layout->>'decks')::int; v_rows := (p_layout->>'rows')::int; v_cols := (p_layout->>'cols')::int;
  if coalesce(v_decks, 0) not between 1 and 2 or coalesce(v_rows, 0) not between 1 and 20 or coalesce(v_cols, 0) not between 1 and 6 then raise exception 'invalid-layout' using errcode = '22023'; end if;
  select count(*), count(distinct s->>'code'), count(distinct (s->>'deck', s->>'row', s->>'col')),
         count(*) filter (where coalesce(s->>'code', '') !~ '^[A-Z0-9]{1,4}$'
           or coalesce((s->>'deck')::int, -1) not between 0 and v_decks - 1 or coalesce((s->>'row')::int, -1) not between 0 and v_rows - 1
           or coalesce((s->>'col')::int, -1) not between 0 and v_cols - 1)
    into v_count, v_codes, v_cells, v_bad
    from jsonb_array_elements(p_layout->'seats') s;
  if v_count not between 1 and 80 or v_codes <> v_count or v_cells <> v_count or v_bad > 0 then raise exception 'invalid-layout' using errcode = '22023'; end if;
  return v_count;
end $$;

-- Online holds that ran out free their seats.
create function public.bus_expire_holds() returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  with gone as (
    update public.bus_tickets set status = 'expired', cancelled_at = now(), cancel_reason = 'Hết thời gian giữ ghế'
    where status = 'held' and hold_until < now() returning id
  ), freed as (delete from public.bus_ticket_seats where ticket_id in (select id from gone))
  select count(*) into v_count from gone;
  return v_count;
end $$;
revoke all on function public.bus_expire_holds() from public, anon, authenticated;

create function private.bus_notify_operator(p_operator uuid, p_kind text, p_title text, p_body text, p_ref text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, link, ref)
  select m.user_id, p_kind, left(p_title, 200), left(p_body, 1000), '/partner/bus', p_ref
  from public.bus_members m where m.operator_id = p_operator
$$;

create function private.bus_trip_json(t public.bus_trips) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'departs_at', t.departs_at,
    'arrives_at', t.departs_at + make_interval(mins => r.duration_minutes),
    'price', t.price, 'status', t.status, 'seat_count', t.seat_count,
    'seats_left', t.seat_count - (select count(*) from public.bus_ticket_seats s where s.trip_id = t.id),
    'route', jsonb_build_object('id', r.id, 'from_stop', r.from_stop, 'from_name', r.from_name, 'to_stop', r.to_stop, 'to_name', r.to_name,
      'pickup', r.pickup, 'dropoff', r.dropoff, 'duration_minutes', r.duration_minutes, 'free_cancel_hours', r.free_cancel_hours, 'note', r.note),
    'vehicle', jsonb_build_object('name', v.name, 'kind', v.kind),
    'operator', jsonb_build_object('id', o.id, 'name', o.name, 'phone', o.phone),
    'payment', jsonb_build_object('online', o.pay_online, 'direct', o.pay_direct))
  from public.bus_routes r join public.bus_vehicles v on v.id = t.vehicle_id join public.bus_operators o on o.id = r.operator_id
  where r.id = t.route_id
$$;

-- ───────────────────────────────────────────────────────── Travellers

-- Departures between two stops on a day (Vietnam time), soonest first.
create function public.bus_search(p_from text, p_to text, p_date date) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.bus_expire_holds();
  return coalesce((select jsonb_agg(private.bus_trip_json(t) order by t.departs_at)
    from public.bus_trips t join public.bus_routes r on r.id = t.route_id join public.bus_operators o on o.id = r.operator_id
    where r.published and o.status = 'approved' and t.status = 'open'
      and r.from_stop = p_from and r.to_stop = p_to
      and (t.departs_at at time zone 'Asia/Ho_Chi_Minh')::date = p_date
      and t.departs_at > now() + interval '15 minutes'), '[]'::jsonb);
end $$;
revoke all on function public.bus_search(text, text, date) from public;
grant execute on function public.bus_search(text, text, date) to anon, authenticated;

-- Routes that have departures coming up, for the search form.
create function public.bus_route_pairs() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x->>'from_name', x->>'to_name'), '[]'::jsonb) from (
    select jsonb_build_object('from_stop', r.from_stop, 'from_name', min(r.from_name), 'to_stop', r.to_stop, 'to_name', min(r.to_name),
      'next', min(t.departs_at), 'from_price', min(t.price)) as x
    from public.bus_routes r join public.bus_operators o on o.id = r.operator_id join public.bus_trips t on t.route_id = r.id
    where r.published and o.status = 'approved' and t.status = 'open' and t.departs_at > now() + interval '15 minutes'
    group by r.from_stop, r.to_stop) s
$$;
revoke all on function public.bus_route_pairs() from public;
grant execute on function public.bus_route_pairs() to anon, authenticated;

-- One departure with its seat map and which seats are taken. Who holds a
-- seat is never shown, only that it is taken.
create function public.bus_trip_detail(p_trip uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t public.bus_trips;
begin
  perform public.bus_expire_holds();
  select tr.* into t from public.bus_trips tr join public.bus_routes r on r.id = tr.route_id join public.bus_operators o on o.id = r.operator_id
    where tr.id = p_trip and r.published and o.status = 'approved';
  if t.id is null then raise exception 'trip-unavailable' using errcode = 'P0002'; end if;
  return private.bus_trip_json(t) || jsonb_build_object('layout', t.layout,
    'taken', coalesce((select jsonb_agg(seat_code order by seat_code) from public.bus_ticket_seats where trip_id = t.id), '[]'::jsonb),
    'bookable', t.status = 'open' and t.departs_at > now() + interval '15 minutes');
end $$;
revoke all on function public.bus_trip_detail(uuid) from public;
grant execute on function public.bus_trip_detail(uuid) to anon, authenticated;

create function private.bus_ticket_json(k public.bus_tickets) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', k.id, 'seats', to_jsonb(k.seats), 'passenger_name', k.passenger_name, 'phone', k.phone,
    'total_price', k.total_price, 'payment_method', k.payment_method, 'status', k.status, 'payment_status', k.payment_status,
    'payment_code', k.payment_code, 'hold_until', k.hold_until, 'paid_at', k.paid_at, 'cancelled_at', k.cancelled_at,
    'cancel_reason', k.cancel_reason, 'refund_amount', k.refund_amount, 'refunded_at', k.refunded_at,
    'refund_account_set', k.refund_account is not null, 'created_at', k.created_at, 'trip', k.snapshot,
    'free_cancel_until', (k.snapshot->>'departs_at')::timestamptz - make_interval(hours => coalesce((k.snapshot->'route'->>'free_cancel_hours')::int, 0)))
$$;

-- Take seats. Online: held 15 minutes for the transfer. Direct: confirmed now,
-- paid to the operator on boarding. Retrying with the same key returns the
-- same ticket instead of taking more seats.
create function public.bus_reserve(p_trip uuid, p_seats text[], p_name text, p_phone text, p_method text, p_key uuid, p_expected_total bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t public.bus_trips; prior public.bus_tickets; k public.bus_tickets; v_trip jsonb; v_seats text[]; v_total bigint; v_code text;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode = '42501'; end if;
  if p_key is null then raise exception 'invalid-request' using errcode = '22023'; end if;
  select * into prior from public.bus_tickets where user_id = auth.uid() and request_key = p_key;
  if prior.id is not null then
    if prior.trip_id <> p_trip or prior.seats <> (select array_agg(s order by s) from unnest(p_seats) s) or prior.payment_method <> p_method then
      raise exception 'request-key-conflict' using errcode = '22023';
    end if;
    return private.bus_ticket_json(prior);
  end if;
  perform public.bus_expire_holds();
  select * into t from public.bus_trips where id = p_trip for update;
  v_trip := case when t.id is not null then private.bus_trip_json(t) end;
  if t.id is null or t.status <> 'open' or t.departs_at <= now() + interval '15 minutes'
     or not exists (select 1 from public.bus_routes r join public.bus_operators o on o.id = r.operator_id where r.id = t.route_id and r.published and o.status = 'approved') then
    raise exception 'trip-unavailable' using errcode = 'P0002';
  end if;
  select array_agg(distinct s order by s) into v_seats from unnest(p_seats) s;
  if v_seats is null or cardinality(v_seats) <> cardinality(p_seats) or cardinality(v_seats) not between 1 and 10 then raise exception 'invalid-seats' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_seats) s where not exists (select 1 from jsonb_array_elements(t.layout->'seats') e where e->>'code' = s)) then
    raise exception 'invalid-seats' using errcode = '22023';
  end if;
  if p_method not in ('online', 'direct') or not coalesce((v_trip->'payment'->>p_method)::boolean, false) then
    raise exception 'payment-method-unavailable' using errcode = '22023';
  end if;
  if char_length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) not between 9 and 15 then raise exception 'invalid-phone' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 150 then raise exception 'invalid-name' using errcode = '22023'; end if;
  v_total := t.price * cardinality(v_seats);
  if p_expected_total is distinct from v_total then raise exception 'price-changed' using errcode = '22023'; end if;

  insert into public.bus_tickets (trip_id, user_id, request_key, seats, passenger_name, phone, total_price, payment_method, status, hold_until, snapshot)
    values (t.id, auth.uid(), p_key, v_seats, btrim(p_name), btrim(p_phone), v_total, p_method,
      case when p_method = 'online' then 'held' else 'confirmed' end,
      case when p_method = 'online' then now() + interval '15 minutes' end, v_trip)
    returning * into k;
  begin
    insert into public.bus_ticket_seats (trip_id, seat_code, ticket_id) select t.id, s, k.id from unnest(v_seats) s;
  exception when unique_violation then
    raise exception 'seat-taken' using errcode = '23505';
  end;
  if p_method = 'direct' then
    perform private.bus_notify_operator((v_trip->'operator'->>'id')::uuid, 'bus.ticket', 'Vé mới: ' || array_to_string(v_seats, ', '),
      btrim(p_name) || ' · ' || (v_trip->'route'->>'from_name') || ' → ' || (v_trip->'route'->>'to_name') || ' ' ||
      to_char(t.departs_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') || '. Khách trả ' || public.vnd(v_total) || ' khi lên xe.', k.id::text);
    perform public.notify(auth.uid(), 'bus.confirmed', 'Đã giữ ghế ' || array_to_string(v_seats, ', '),
      (v_trip->'route'->>'from_name') || ' → ' || (v_trip->'route'->>'to_name') || ' ' || to_char(t.departs_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') ||
      '. Thanh toán ' || public.vnd(v_total) || ' cho nhà xe khi lên xe. Mã vé ' || k.payment_code || '.', '/bus/ticket/' || k.id, k.id::text);
  end if;
  return private.bus_ticket_json(k);
end $$;
revoke all on function public.bus_reserve(uuid, text[], text, text, text, uuid, bigint) from public, anon;
grant execute on function public.bus_reserve(uuid, text[], text, text, text, uuid, bigint) to authenticated;

create function public.bus_ticket(p_ticket uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.bus_tickets;
begin
  perform public.bus_expire_holds();
  select * into k from public.bus_tickets where id = p_ticket;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode = '42501'; end if;
  return private.bus_ticket_json(k);
end $$;
revoke all on function public.bus_ticket(uuid) from public, anon;
grant execute on function public.bus_ticket(uuid) to authenticated;

create function public.bus_my_tickets() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.bus_expire_holds();
  return coalesce((select jsonb_agg(private.bus_ticket_json(k) order by (k.snapshot->>'departs_at')::timestamptz desc)
    from public.bus_tickets k where k.user_id = auth.uid()), '[]'::jsonb);
end $$;
revoke all on function public.bus_my_tickets() from public, anon;
grant execute on function public.bus_my_tickets() to authenticated;

-- What cancelling now gives back.
create function private.bus_refund_for(k public.bus_tickets) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_departs timestamptz := (k.snapshot->>'departs_at')::timestamptz;
        v_free timestamptz := v_departs - make_interval(hours => coalesce((k.snapshot->'route'->>'free_cancel_hours')::int, 0));
begin
  if k.status not in ('held', 'confirmed') or v_departs <= now() then
    return jsonb_build_object('cancellable', false, 'reason', 'too-late', 'refund', 0);
  end if;
  if k.payment_status <> 'paid' then return jsonb_build_object('cancellable', true, 'refund', 0, 'unpaid', true); end if;
  return jsonb_build_object('cancellable', true, 'refund', case when now() <= v_free then k.total_price else 0 end, 'free_until', v_free);
end $$;

create function public.bus_refund_quote(p_ticket uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare k public.bus_tickets;
begin
  select * into k from public.bus_tickets where id = p_ticket;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode = '42501'; end if;
  return private.bus_refund_for(k);
end $$;
revoke all on function public.bus_refund_quote(uuid) from public, anon;
grant execute on function public.bus_refund_quote(uuid) to authenticated;

create function public.bus_cancel_ticket(p_ticket uuid, p_reason text, p_bank text, p_account text, p_holder text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.bus_tickets; q jsonb; v_refund bigint;
begin
  select * into k from public.bus_tickets where id = p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode = '42501'; end if;
  q := private.bus_refund_for(k);
  if not (q->>'cancellable')::boolean then raise exception 'too-late' using errcode = '22023'; end if;
  v_refund := (q->>'refund')::bigint;
  if v_refund > 0 and (coalesce(btrim(p_bank), '') = '' or coalesce(p_account, '') !~ '^[0-9]{6,20}$' or char_length(btrim(coalesce(p_holder, ''))) < 2) then
    raise exception 'refund-account-required' using errcode = '22023';
  end if;
  update public.bus_tickets set status = 'cancelled', cancelled_at = now(), cancel_reason = left(nullif(btrim(p_reason), ''), 500),
    refund_amount = v_refund,
    payment_status = case when v_refund > 0 then 'refund_pending' else payment_status end,
    refund_bank = case when v_refund > 0 then left(btrim(p_bank), 100) end,
    refund_account = case when v_refund > 0 then p_account end,
    refund_holder = case when v_refund > 0 then left(btrim(p_holder), 150) end
    where id = k.id returning * into k;
  delete from public.bus_ticket_seats where ticket_id = k.id;
  if k.payment_status <> 'unpaid' or k.payment_method = 'direct' then
    perform private.bus_notify_operator((k.snapshot->'operator'->>'id')::uuid, 'bus.cancelled', 'Khách huỷ vé ' || array_to_string(k.seats, ', '),
      k.passenger_name || ' · ' || to_char((k.snapshot->>'departs_at')::timestamptz at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') || '. Ghế đã mở bán lại.', k.id::text);
  end if;
  return private.bus_ticket_json(k);
end $$;
revoke all on function public.bus_cancel_ticket(uuid, text, text, text, text) from public, anon;
grant execute on function public.bus_cancel_ticket(uuid, text, text, text, text) to authenticated;

-- ───────────────────────────────────────────────────────── Operators

create function public.bus_apply(p_name text, p_phone text, p_address text, p_license text, p_description text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode = '42501'; end if;
  if exists (select 1 from public.bus_operators where applicant_id = auth.uid() and status = 'pending') then
    raise exception 'application-pending' using errcode = '23505';
  end if;
  insert into public.bus_operators (applicant_id, name, phone, address, license_no, description)
    values (auth.uid(), btrim(p_name), btrim(p_phone), btrim(p_address), nullif(btrim(coalesce(p_license, '')), ''), left(coalesce(p_description, ''), 2000))
    returning id into v_id;
  return v_id;
end $$;
revoke all on function public.bus_apply(text, text, text, text, text) from public, anon;
grant execute on function public.bus_apply(text, text, text, text, text) to authenticated;

-- The caller's operators and applications.
create function public.bus_my_operators() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'status', o.status, 'review_note', o.review_note,
      'role', coalesce(m.role, case when o.applicant_id = auth.uid() then 'applicant' end),
      'phone', o.phone, 'address', o.address, 'commission_pct', o.commission_pct,
      'payment', jsonb_build_object('online', o.pay_online, 'direct', o.pay_direct),
      'payout', case when m.role = 'owner' then jsonb_build_object('bank', o.payout_bank, 'account', o.payout_account, 'holder', o.payout_holder) end)
    order by o.created_at desc), '[]'::jsonb)
  from public.bus_operators o left join public.bus_members m on m.operator_id = o.id and m.user_id = auth.uid()
  where m.user_id is not null or o.applicant_id = auth.uid()
$$;
revoke all on function public.bus_my_operators() from public, anon;
grant execute on function public.bus_my_operators() to authenticated;

create function public.bus_operator_overview(p_operator uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.bus_require(p_operator);
  perform public.bus_expire_holds();
  return jsonb_build_object(
    'vehicles', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'kind', v.kind, 'layout', v.layout, 'seat_count', v.seat_count, 'active', v.active) order by v.created_at)
      from public.bus_vehicles v where v.operator_id = p_operator), '[]'::jsonb),
    'routes', coalesce((select jsonb_agg(to_jsonb(r) - 'operator_id' order by r.from_name, r.to_name) from public.bus_routes r where r.operator_id = p_operator), '[]'::jsonb),
    'trips', coalesce((select jsonb_agg(private.bus_trip_json(t) || jsonb_build_object('vehicle_id', t.vehicle_id,
        'sold', (select count(*) from public.bus_ticket_seats s join public.bus_tickets k on k.id = s.ticket_id where s.trip_id = t.id and k.status <> 'held'),
        'held', (select count(*) from public.bus_ticket_seats s join public.bus_tickets k on k.id = s.ticket_id where s.trip_id = t.id and k.status = 'held'))
      order by t.departs_at)
      from public.bus_trips t join public.bus_routes r on r.id = t.route_id
      where r.operator_id = p_operator and t.departs_at > now() - interval '1 day' and t.departs_at < now() + interval '62 days'), '[]'::jsonb));
end $$;
revoke all on function public.bus_operator_overview(uuid) from public, anon;
grant execute on function public.bus_operator_overview(uuid) to authenticated;

create function public.bus_save_vehicle(p_operator uuid, p_vehicle uuid, p_name text, p_kind text, p_layout jsonb, p_active boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_count int;
begin
  perform private.bus_require(p_operator, true);
  v_count := private.bus_layout_seats(p_layout);
  if p_vehicle is null then
    insert into public.bus_vehicles (operator_id, name, kind, layout, seat_count, active)
      values (p_operator, btrim(p_name), p_kind, p_layout, v_count, coalesce(p_active, true)) returning id into v_id;
  else
    update public.bus_vehicles set name = btrim(p_name), kind = p_kind, layout = p_layout, seat_count = v_count, active = coalesce(p_active, true)
      where id = p_vehicle and operator_id = p_operator returning id into v_id;
    if v_id is null then raise exception 'not-your-operator' using errcode = '42501'; end if;
  end if;
  return v_id;
end $$;
revoke all on function public.bus_save_vehicle(uuid, uuid, text, text, jsonb, boolean) from public, anon;
grant execute on function public.bus_save_vehicle(uuid, uuid, text, text, jsonb, boolean) to authenticated;

create function public.bus_save_route(p_operator uuid, p_route uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.bus_require(p_operator, true);
  if p_route is null then
    insert into public.bus_routes (operator_id, from_stop, from_name, to_stop, to_name, pickup, dropoff, duration_minutes, free_cancel_hours, note, published)
      values (p_operator, p->>'from_stop', btrim(p->>'from_name'), p->>'to_stop', btrim(p->>'to_name'), btrim(p->>'pickup'), btrim(p->>'dropoff'),
        (p->>'duration_minutes')::int, coalesce((p->>'free_cancel_hours')::int, 24), left(coalesce(p->>'note', ''), 1000), coalesce((p->>'published')::boolean, false))
      returning id into v_id;
  else
    update public.bus_routes set from_stop = p->>'from_stop', from_name = btrim(p->>'from_name'), to_stop = p->>'to_stop', to_name = btrim(p->>'to_name'),
        pickup = btrim(p->>'pickup'), dropoff = btrim(p->>'dropoff'), duration_minutes = (p->>'duration_minutes')::int,
        free_cancel_hours = coalesce((p->>'free_cancel_hours')::int, 24), note = left(coalesce(p->>'note', ''), 1000),
        published = coalesce((p->>'published')::boolean, published)
      where id = p_route and operator_id = p_operator returning id into v_id;
    if v_id is null then raise exception 'not-your-operator' using errcode = '42501'; end if;
  end if;
  return v_id;
end $$;
revoke all on function public.bus_save_route(uuid, uuid, jsonb) from public, anon;
grant execute on function public.bus_save_route(uuid, uuid, jsonb) to authenticated;

-- Departures every day from p_start to p_end at each time (Vietnam time).
-- Existing departures at the same minute are left as they are.
create function public.bus_schedule_trips(p_route uuid, p_vehicle uuid, p_start date, p_end date, p_times text[], p_price bigint) returns int
language plpgsql security definer set search_path = '' as $$
declare r public.bus_routes; v public.bus_vehicles; v_count int;
begin
  select * into r from public.bus_routes where id = p_route;
  if r.id is null then raise exception 'not-your-operator' using errcode = '42501'; end if;
  perform private.bus_require(r.operator_id, true);
  select * into v from public.bus_vehicles where id = p_vehicle and operator_id = r.operator_id and active;
  if v.id is null then raise exception 'vehicle-unavailable' using errcode = '22023'; end if;
  if p_start is null or p_end is null or p_end < p_start or p_end - p_start > 62 or p_start < (now() at time zone 'Asia/Ho_Chi_Minh')::date then
    raise exception 'invalid-dates' using errcode = '22023';
  end if;
  if p_times is null or cardinality(p_times) not between 1 and 24 or exists (select 1 from unnest(p_times) x where x !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
    raise exception 'invalid-times' using errcode = '22023';
  end if;
  insert into public.bus_trips (route_id, vehicle_id, departs_at, price, layout, seat_count)
    select r.id, v.id, (d::date + x::time) at time zone 'Asia/Ho_Chi_Minh', p_price, v.layout, v.seat_count
    from generate_series(p_start, p_end, interval '1 day') d cross join unnest(p_times) x
    where (d::date + x::time) at time zone 'Asia/Ho_Chi_Minh' > now()
    on conflict (route_id, departs_at) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.bus_schedule_trips(uuid, uuid, date, date, text[], bigint) from public, anon;
grant execute on function public.bus_schedule_trips(uuid, uuid, date, date, text[], bigint) to authenticated;

-- Open, stop selling, or cancel a departure. Cancelling cancels its tickets:
-- what was paid online is refunded in full, and each traveller is told.
create function public.bus_set_trip(p_trip uuid, p_status text, p_price bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.bus_trips; v_operator uuid; k public.bus_tickets;
begin
  select * into t from public.bus_trips where id = p_trip for update;
  select operator_id into v_operator from public.bus_routes where id = t.route_id;
  if t.id is null then raise exception 'not-your-operator' using errcode = '42501'; end if;
  perform private.bus_require(v_operator, true);
  if t.status = 'cancelled' then raise exception 'trip-cancelled' using errcode = '22023'; end if;
  if p_status not in ('open', 'closed', 'cancelled') then raise exception 'invalid-status' using errcode = '22023'; end if;
  if p_price is not null and p_price <> t.price then
    if exists (select 1 from public.bus_tickets where trip_id = t.id and status in ('held', 'confirmed')) then raise exception 'trip-has-tickets' using errcode = '22023'; end if;
    update public.bus_trips set price = p_price where id = t.id;
  end if;
  update public.bus_trips set status = p_status where id = t.id;
  if p_status = 'cancelled' then
    for k in select * from public.bus_tickets where trip_id = t.id and status in ('held', 'confirmed') for update loop
      update public.bus_tickets set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Nhà xe huỷ chuyến',
        refund_amount = case when payment_status = 'paid' then total_price else 0 end,
        payment_status = case when payment_status = 'paid' then 'refund_pending' else payment_status end
        where id = k.id;
      perform public.notify(k.user_id, 'bus.trip_cancelled', 'Nhà xe huỷ chuyến ' || to_char(t.departs_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM'),
        (k.snapshot->'route'->>'from_name') || ' → ' || (k.snapshot->'route'->>'to_name') || case when k.payment_status = 'paid'
          then '. FoodTrip hoàn ' || public.vnd(k.total_price) || ' cho bạn; hãy nhập tài khoản nhận hoàn tiền trong vé.' else '.' end,
        '/bus/ticket/' || k.id, k.id::text);
    end loop;
    delete from public.bus_ticket_seats where trip_id = t.id;
  end if;
end $$;
revoke all on function public.bus_set_trip(uuid, text, bigint) from public, anon;
grant execute on function public.bus_set_trip(uuid, text, bigint) to authenticated;

-- A traveller whose trip was cancelled by the operator adds where to refund.
create function public.bus_set_refund_account(p_ticket uuid, p_bank text, p_account text, p_holder text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(btrim(p_bank), '') = '' or coalesce(p_account, '') !~ '^[0-9]{6,20}$' or char_length(btrim(coalesce(p_holder, ''))) < 2 then
    raise exception 'refund-account-required' using errcode = '22023';
  end if;
  update public.bus_tickets set refund_bank = left(btrim(p_bank), 100), refund_account = p_account, refund_holder = left(btrim(p_holder), 150)
    where id = p_ticket and user_id = auth.uid() and payment_status = 'refund_pending';
  if not found then raise exception 'not-your-ticket' using errcode = '42501'; end if;
end $$;
revoke all on function public.bus_set_refund_account(uuid, text, text, text) from public, anon;
grant execute on function public.bus_set_refund_account(uuid, text, text, text) to authenticated;

-- Passenger list for a departure: staff need it at the door.
create function public.bus_trip_manifest(p_trip uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_operator uuid;
begin
  select r.operator_id into v_operator from public.bus_trips t join public.bus_routes r on r.id = t.route_id where t.id = p_trip;
  perform private.bus_require(v_operator);
  return coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'seats', to_jsonb(k.seats), 'passenger_name', k.passenger_name, 'phone', k.phone,
      'total_price', k.total_price, 'payment_method', k.payment_method, 'status', k.status, 'payment_status', k.payment_status,
      'payment_code', k.payment_code, 'hold_until', k.hold_until) order by k.seats[1])
    from public.bus_tickets k where k.trip_id = p_trip and k.status in ('held', 'confirmed', 'boarded', 'no_show')), '[]'::jsonb);
end $$;
revoke all on function public.bus_trip_manifest(uuid) from public, anon;
grant execute on function public.bus_trip_manifest(uuid) to authenticated;

-- At the door: boarded (and, paying the operator, paid) or did not show up.
create function public.bus_mark_ticket(p_ticket uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.bus_tickets;
begin
  select * into k from public.bus_tickets where id = p_ticket for update;
  if k.id is null then raise exception 'not-your-operator' using errcode = '42501'; end if;
  perform private.bus_require((k.snapshot->'operator'->>'id')::uuid);
  if p_status not in ('boarded', 'no_show') then raise exception 'invalid-status' using errcode = '22023'; end if;
  if k.status not in ('confirmed', 'boarded', 'no_show') then raise exception 'ticket-not-active' using errcode = '22023'; end if;
  if (k.snapshot->>'departs_at')::timestamptz > now() + interval '3 hours' then raise exception 'too-early' using errcode = '22023'; end if;
  update public.bus_tickets set status = p_status,
    payment_status = case when p_status = 'boarded' and payment_method = 'direct' then 'paid'
                          when p_status = 'no_show' and payment_method = 'direct' then 'unpaid' else payment_status end,
    paid_at = case when p_status = 'boarded' and payment_method = 'direct' then coalesce(paid_at, now())
                   when p_status = 'no_show' and payment_method = 'direct' then null else paid_at end,
    payment_txn_ref = case when payment_method = 'direct' then case when p_status = 'boarded' then 'OPERATOR' end else payment_txn_ref end
    where id = k.id;
end $$;
revoke all on function public.bus_mark_ticket(uuid, text) from public, anon;
grant execute on function public.bus_mark_ticket(uuid, text) to authenticated;

create function public.bus_set_payment_options(p_operator uuid, p_online boolean, p_direct boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.bus_require(p_operator, true);
  if not (coalesce(p_online, false) or coalesce(p_direct, false)) then raise exception 'payment-option-required' using errcode = '22023'; end if;
  update public.bus_operators set pay_online = coalesce(p_online, false), pay_direct = coalesce(p_direct, false) where id = p_operator;
end $$;
revoke all on function public.bus_set_payment_options(uuid, boolean, boolean) from public, anon;
grant execute on function public.bus_set_payment_options(uuid, boolean, boolean) to authenticated;

create function public.bus_set_payout(p_operator uuid, p_bank text, p_account text, p_holder text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.bus_require(p_operator, true);
  if coalesce(btrim(p_bank), '') = '' or coalesce(p_account, '') !~ '^[0-9]{6,20}$' or char_length(btrim(coalesce(p_holder, ''))) < 2 then
    raise exception 'invalid-payout' using errcode = '22023';
  end if;
  update public.bus_operators set payout_bank = left(btrim(p_bank), 100), payout_account = p_account, payout_holder = left(btrim(p_holder), 150) where id = p_operator;
end $$;
revoke all on function public.bus_set_payout(uuid, text, text, text) from public, anon;
grant execute on function public.bus_set_payout(uuid, text, text, text) to authenticated;

create function public.bus_team(p_operator uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.bus_require(p_operator, true);
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'role', m.role) order by m.role, u.email)
    from public.bus_members m join auth.users u on u.id = m.user_id where m.operator_id = p_operator), '[]'::jsonb);
end $$;
revoke all on function public.bus_team(uuid) from public, anon;
grant execute on function public.bus_team(uuid) to authenticated;

create function public.bus_set_staff(p_operator uuid, p_email text, p_add boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  perform private.bus_require(p_operator, true);
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then raise exception 'account-not-found' using errcode = 'P0002'; end if;
  if p_add then
    insert into public.bus_members (operator_id, user_id, role) values (p_operator, v_user, 'staff') on conflict do nothing;
  else
    delete from public.bus_members where operator_id = p_operator and user_id = v_user and role = 'staff';
  end if;
end $$;
revoke all on function public.bus_set_staff(uuid, text, boolean) from public, anon;
grant execute on function public.bus_set_staff(uuid, text, boolean) to authenticated;

-- ───────────────────────────────────────────────────────── Money

-- Tickets whose trip has run and that FoodTrip has not settled yet. Gross is
-- what the traveller finally paid (a late cancellation keeps its fare).
create function private.bus_settleable(p_operator uuid, p_until date) returns table (id uuid, amount bigint, online boolean)
language sql stable security definer set search_path = '' as $$
  select k.id, k.total_price - k.refund_amount, k.payment_method = 'online'
  from public.bus_tickets k join public.bus_trips t on t.id = k.trip_id join public.bus_routes r on r.id = t.route_id
  where r.operator_id = p_operator and k.settlement_id is null and k.payment_status = 'paid'
    and coalesce(k.payment_txn_ref, '') <> 'DEMO' and k.total_price > k.refund_amount
    and k.status in ('boarded', 'no_show', 'cancelled', 'confirmed')
    and (t.departs_at at time zone 'Asia/Ho_Chi_Minh')::date <= p_until and t.departs_at < now()
$$;

create function public.bus_operator_statement(p_operator uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_pct numeric; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if not (public.is_admin() or private.bus_role(p_operator) = 'owner') then raise exception 'owners-only' using errcode = '42501'; end if;
  select commission_pct into v_pct from public.bus_operators where id = p_operator;
  return jsonb_build_object('commission_pct', v_pct,
    'unsettled', (select jsonb_build_object('count', count(*), 'gross', coalesce(sum(amount), 0),
        'paid_online', coalesce(sum(amount) filter (where online), 0),
        'commission', coalesce(round(sum(amount) * v_pct / 100), 0),
        'net', coalesce(sum(amount) filter (where online), 0) - coalesce(round(sum(amount) * v_pct / 100), 0))
      from private.bus_settleable(p_operator, v_today)),
    'settlements', coalesce((select jsonb_agg(to_jsonb(s) - 'created_by' order by s.created_at desc) from public.bus_settlements s where s.operator_id = p_operator), '[]'::jsonb));
end $$;
revoke all on function public.bus_operator_statement(uuid) from public, anon;
grant execute on function public.bus_operator_statement(uuid) to authenticated;

-- ───────────────────────────────────────────────────────── Admin

create function public.admin_list_bus_operators(p_status text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'phone', o.phone, 'address', o.address, 'license_no', o.license_no,
      'description', o.description, 'status', o.status, 'review_note', o.review_note, 'commission_pct', o.commission_pct, 'created_at', o.created_at,
      'applicant_email', u.email,
      'routes', (select count(*) from public.bus_routes r where r.operator_id = o.id and r.published),
      'upcoming', (select count(*) from public.bus_trips t join public.bus_routes r on r.id = t.route_id where r.operator_id = o.id and t.status = 'open' and t.departs_at > now()))
    order by o.created_at desc)
    from public.bus_operators o join auth.users u on u.id = o.applicant_id
    where p_status is null or o.status = p_status), '[]'::jsonb);
end $$;
revoke all on function public.admin_list_bus_operators(text) from public, anon;
grant execute on function public.admin_list_bus_operators(text) to authenticated;

-- Approve, reject, suspend or reinstate. Approving makes the applicant owner.
create function public.admin_set_bus_operator(p_operator uuid, p_status text, p_note text, p_commission numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.bus_operators;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  if p_status not in ('approved', 'rejected', 'suspended') then raise exception 'invalid-status' using errcode = '22023'; end if;
  update public.bus_operators set status = p_status, review_note = left(coalesce(p_note, ''), 2000), reviewed_at = now(),
    commission_pct = coalesce(p_commission, commission_pct)
    where id = p_operator returning * into o;
  if o.id is null then raise exception 'not-found' using errcode = 'P0002'; end if;
  if p_status = 'approved' then
    insert into public.bus_members (operator_id, user_id, role) values (o.id, o.applicant_id, 'owner') on conflict (operator_id, user_id) do update set role = 'owner';
  end if;
  perform public.notify(o.applicant_id, 'bus.operator', case p_status when 'approved' then 'Nhà xe ' || o.name || ' đã được duyệt'
      when 'rejected' then 'Hồ sơ nhà xe chưa được duyệt' else 'Nhà xe ' || o.name || ' tạm ngừng bán vé' end,
    coalesce(nullif(p_note, ''), case p_status when 'approved' then 'Bạn có thể thêm xe, tuyến và lịch chạy để mở bán vé.' else 'Liên hệ FoodTrip để biết thêm.' end),
    '/partner/bus', o.id::text);
end $$;
revoke all on function public.admin_set_bus_operator(uuid, text, text, numeric) from public, anon;
grant execute on function public.admin_set_bus_operator(uuid, text, text, numeric) to authenticated;

create function public.admin_bus_settlement_candidates() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'gross')::bigint desc) from (
    select jsonb_build_object('operator_id', o.id, 'name', o.name, 'pct', o.commission_pct, 'count', count(*), 'gross', sum(s.amount),
      'paid', coalesce(sum(s.amount) filter (where s.online), 0), 'commission', round(sum(s.amount) * o.commission_pct / 100),
      'net', coalesce(sum(s.amount) filter (where s.online), 0) - round(sum(s.amount) * o.commission_pct / 100),
      'bank', jsonb_build_object('bank_name', o.payout_bank, 'account_number', o.payout_account, 'account_holder', o.payout_holder)) as x
    from public.bus_operators o join lateral private.bus_settleable(o.id, v_today) s on true
    group by o.id) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_bus_settlement_candidates() from public, anon;
grant execute on function public.admin_bus_settlement_candidates() to authenticated;

create function public.admin_create_bus_settlement(p_operator uuid, p_until date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_pct numeric; v_count int; v_gross bigint; v_paid bigint; v_commission bigint;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  if p_until is null or p_until > (now() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'invalid-dates' using errcode = '22023'; end if;
  select commission_pct into v_pct from public.bus_operators where id = p_operator;
  select count(*), coalesce(sum(amount), 0), coalesce(sum(amount) filter (where online), 0) into v_count, v_gross, v_paid
    from private.bus_settleable(p_operator, p_until);
  if v_count = 0 then raise exception 'nothing-to-settle' using errcode = '22023'; end if;
  v_commission := round(v_gross * v_pct / 100);
  insert into public.bus_settlements (operator_id, period_end, item_count, gross, commission_pct, commission, net, created_by)
    values (p_operator, p_until, v_count, v_gross, v_pct, v_commission, v_paid - v_commission, auth.uid()) returning id into v_id;
  update public.bus_tickets set settlement_id = v_id where id in (select id from private.bus_settleable(p_operator, p_until));
  perform private.bus_notify_operator(p_operator, 'settlement.created',
    case when v_paid - v_commission >= 0 then 'Kỳ đối soát mới: ' || public.vnd(v_paid - v_commission) else 'Kỳ đối soát hoa hồng: ' || public.vnd(v_commission - v_paid) end,
    v_count || ' vé đến ' || to_char(p_until, 'DD/MM/YYYY') || case when v_paid - v_commission >= 0
      then '. FoodTrip sẽ chuyển ' || public.vnd(v_paid - v_commission) || ' vào tài khoản của bạn.' else '. Vui lòng chuyển hoa hồng cho FoodTrip trong 7 ngày.' end, v_id::text);
  return v_id;
end $$;
revoke all on function public.admin_create_bus_settlement(uuid, date) from public, anon;
grant execute on function public.admin_create_bus_settlement(uuid, date) to authenticated;

create function public.admin_mark_bus_settlement_paid(p_settlement uuid, p_reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.bus_settlements;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  update public.bus_settlements set status = 'paid', paid_at = now(), reference = left(nullif(btrim(p_reference), ''), 200)
    where id = p_settlement and status = 'pending' returning * into s;
  if s.id is null then raise exception 'not-found' using errcode = 'P0002'; end if;
  perform private.bus_notify_operator(s.operator_id, 'settlement.paid',
    case when s.net >= 0 then 'FoodTrip đã chuyển ' || public.vnd(s.net) else 'Đã ghi nhận thanh toán hoa hồng' end,
    'Mã giao dịch: ' || coalesce(s.reference, '—') || '.', s.id::text);
end $$;
revoke all on function public.admin_mark_bus_settlement_paid(uuid, text) from public, anon;
grant execute on function public.admin_mark_bus_settlement_paid(uuid, text) to authenticated;

create function public.admin_bus_settlements() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(s) || jsonb_build_object('operator_name', o.name,
      'bank', jsonb_build_object('bank_name', o.payout_bank, 'account_number', o.payout_account, 'account_holder', o.payout_holder))
    order by s.status desc, s.created_at desc)
    from public.bus_settlements s join public.bus_operators o on o.id = s.operator_id
    where s.status = 'pending' or s.created_at > now() - interval '60 days'), '[]'::jsonb);
end $$;
revoke all on function public.admin_bus_settlements() from public, anon;
grant execute on function public.admin_bus_settlements() to authenticated;

-- Refunds FoodTrip owes travellers, and marking one done.
create function public.admin_bus_refunds() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'payment_code', k.payment_code, 'passenger_name', k.passenger_name, 'phone', k.phone,
      'refund_amount', k.refund_amount, 'bank', k.refund_bank, 'account', k.refund_account, 'holder', k.refund_holder,
      'cancelled_at', k.cancelled_at, 'cancel_reason', k.cancel_reason, 'trip', k.snapshot) order by k.cancelled_at)
    from public.bus_tickets k where k.payment_status = 'refund_pending'), '[]'::jsonb);
end $$;
revoke all on function public.admin_bus_refunds() from public, anon;
grant execute on function public.admin_bus_refunds() to authenticated;

create function public.admin_complete_bus_refund(p_ticket uuid, p_reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.bus_tickets;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  update public.bus_tickets set payment_status = 'refunded', refunded_at = now(), refund_reference = left(nullif(btrim(p_reference), ''), 200)
    where id = p_ticket and payment_status = 'refund_pending' and refund_account is not null returning * into k;
  if k.id is null then raise exception 'not-found' using errcode = 'P0002'; end if;
  perform public.notify(k.user_id, 'bus.refunded', 'Đã hoàn ' || public.vnd(k.refund_amount),
    'Vé ' || k.payment_code || '. Mã giao dịch: ' || coalesce(k.refund_reference, '—') || '.', '/bus/ticket/' || k.id, k.id::text);
end $$;
revoke all on function public.admin_complete_bus_refund(uuid, text) from public, anon;
grant execute on function public.admin_complete_bus_refund(uuid, text) to authenticated;

-- ───────────────────────────────────────────────────────── SePay

-- As in 20261207090000_pay_at_venue.sql, with bus tickets matched third. A
-- transfer that arrives after the hold ran out takes the seats back if they
-- are still free; if someone else has them, it is left for a refund.
create or replace function public.apply_sepay_transfer(p_tx jsonb,p_expected_account text,p_mock boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_id bigint; v_amount bigint; v_code text; v_account text; v_provider text;
  b public.bookings; r public.tour_reservations; k public.bus_tickets; existing public.payment_transactions; v_outcome text; v_received bigint;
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
    if b.id is null and r.id is null then
      select * into k from public.bus_tickets where payment_code=v_code for update;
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
    elsif k.id is not null then
      if k.payment_method<>'online' then v_outcome:='pay-operator';
      elsif k.payment_status<>'unpaid' or k.status not in ('held','expired') then v_outcome:='not-pending';
      else
        select coalesce(sum(amount),0)+v_amount into v_received from public.payment_transactions
          where bus_ticket_id=k.id and provider=v_provider and outcome='underpaid';
        v_outcome:=case when v_received<k.total_price then 'underpaid' else 'paid' end;
        if v_outcome='paid' and k.status='expired' then
          begin
            insert into public.bus_ticket_seats(trip_id,seat_code,ticket_id) select k.trip_id,s,k.id from unnest(k.seats) s;
          exception when unique_violation then
            v_outcome:='seats-gone';
          end;
        end if;
        if v_outcome='paid' then
          update public.bus_tickets set status='confirmed',payment_status='paid',hold_until=null,cancelled_at=null,cancel_reason=null,
            payment_txn_ref=case when p_mock then 'DEMO' else 'SEPAY-'||v_id end,
            paid_at=coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,now()) where id=k.id;
          update public.payment_transactions set outcome='paid-partial'
            where bus_ticket_id=k.id and provider=v_provider and outcome='underpaid';
          perform public.notify(k.user_id,'bus.confirmed','Đã thanh toán vé '||array_to_string(k.seats,', '),
            (k.snapshot->'route'->>'from_name')||' → '||(k.snapshot->'route'->>'to_name')||' '||
            to_char((k.snapshot->>'departs_at')::timestamptz at time zone 'Asia/Ho_Chi_Minh','HH24:MI DD/MM')||
            '. Đón tại '||(k.snapshot->'route'->>'pickup')||'. Mã vé '||k.payment_code||'.','/bus/ticket/'||k.id,k.id::text);
          perform private.bus_notify_operator((k.snapshot->'operator'->>'id')::uuid,'bus.ticket','Vé mới: '||array_to_string(k.seats,', '),
            k.passenger_name||' · '||to_char((k.snapshot->>'departs_at')::timestamptz at time zone 'Asia/Ho_Chi_Minh','HH24:MI DD/MM')||
            '. Đã thanh toán qua FoodTrip.',k.id::text);
        end if;
      end if;
    else
      v_outcome:='no-booking';
    end if;
  end if;
  insert into public.payment_transactions(id,provider,booking_id,reservation_id,bus_ticket_id,payment_code,amount,content,reference_code,
    account_number,gateway,transaction_date,raw,outcome)
    values(v_id,v_provider,b.id,r.id,k.id,v_code,v_amount,left(p_tx->>'content',2000),left(p_tx->>'referenceCode',200),
      v_account,left(p_tx->>'gateway',100),coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,now()),p_tx,v_outcome);
  return jsonb_build_object('success',true,'outcome',v_outcome,'transactionId',v_id,'mock',p_mock,
    'kind',case when b.id is not null then 'booking' when r.id is not null then 'tour' when k.id is not null then 'bus' end);
end $$;
revoke all on function public.apply_sepay_transfer(jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.apply_sepay_transfer(jsonb,text,boolean) to service_role;

-- ───────────────────────────────────────────────────────── Account deletion

-- As in 20261127090000, plus bus operators and bus tickets (the operator's and
-- the accounts' record of a fare).
create or replace function public.account_deletion_blockers(p_user uuid default null) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := coalesce(p_user, auth.uid()); r text[] := '{}';
begin
  if v is null then raise exception 'auth-required' using errcode = '42501'; end if;
  if p_user is not null and auth.uid() is not null and p_user <> auth.uid() then
    raise exception 'not-allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.admin_users where user_id = v) then r := array_append(r, 'admin'); end if;
  if exists (select 1 from public.property_managers where user_id = v) then r := array_append(r, 'stay-partner'); end if;
  if exists (select 1 from public.tour_members where user_id = v)
    or exists (select 1 from public.tour_operators where applicant_id = v) then r := array_append(r, 'tour-partner'); end if;
  if exists (select 1 from public.bus_members where user_id = v)
    or exists (select 1 from public.bus_operators where applicant_id = v) then r := array_append(r, 'bus-partner'); end if;
  if exists (select 1 from public.bookings where user_id = v and payment_status = 'pending') then r := array_append(r, 'booking-active'); end if;
  if exists (select 1 from public.bookings where user_id = v and payment_status in ('paid', 'refunded')) then r := array_append(r, 'booking-record'); end if;
  if exists (select 1 from public.tour_reservations where user_id = v) then r := array_append(r, 'tour-record'); end if;
  if exists (select 1 from public.bus_tickets where user_id = v) then r := array_append(r, 'bus-record'); end if;
  return r;
end $$;
revoke all on function public.account_deletion_blockers(uuid) from public, anon;
grant execute on function public.account_deletion_blockers(uuid) to authenticated, service_role;

select cron.schedule('ft-expire-bus-holds', '*/5 * * * *', 'select public.bus_expire_holds()');

commit;
