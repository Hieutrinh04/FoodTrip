-- Tour pricing as travel agencies publish it: an adult price per departure, a
-- child price as a share of it (with the ages it applies to), infants free,
-- lodging standards with a per-person surcharge (3-star / 4-star…) and a
-- single-room supplement. A reservation records its party and lodging and the
-- server computes the total; everything downstream (payment, refund,
-- settlement) keeps reading total_price. Operators can also open a departure
-- every day (or chosen weekdays) over a date range in one go.

-- ── Tour fields ──────────────────────────────────────────────────────────────
alter table public.tours
  add column if not exists tour_code text check (tour_code is null or char_length(tour_code) between 2 and 30),
  add column if not exists child_price_pct int check (child_price_pct is null or child_price_pct between 0 and 100),
  add column if not exists child_age_min int check (child_age_min is null or child_age_min between 0 and 17),
  add column if not exists child_age_max int check (child_age_max is null or child_age_max between 1 and 17),
  add column if not exists lodging text check (lodging is null or char_length(lodging) <= 1000),
  add column if not exists lodging_options jsonb not null default '[]'::jsonb
    check (jsonb_typeof(lodging_options) = 'array' and jsonb_array_length(lodging_options) <= 5);

-- ── Reservation party ────────────────────────────────────────────────────────
alter table public.tour_reservations
  add column if not exists adults int check (adults is null or adults between 1 and 20),
  add column if not exists children int not null default 0 check (children between 0 and 19),
  add column if not exists infants int not null default 0 check (infants between 0 and 10),
  add column if not exists lodging_option text check (lodging_option is null or char_length(lodging_option) <= 80),
  add column if not exists single_rooms int not null default 0 check (single_rooms between 0 and 20),
  add column if not exists price_breakdown jsonb check (price_breakdown is null or jsonb_typeof(price_breakdown) = 'object');
update public.tour_reservations set adults = seats where adults is null;
alter table public.tour_reservations drop constraint if exists tour_reservations_party_seats;
alter table public.tour_reservations add constraint tour_reservations_party_seats
  check (adults is null or adults + children = seats);

-- ── Pricing ──────────────────────────────────────────────────────────────────
-- What travellers see of a tour's pricing rules.
create or replace function public.tour_pricing_json(p_tour uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tour_code', t.tour_code, 'child_price_pct', t.child_price_pct,
    'child_age_min', t.child_age_min, 'child_age_max', t.child_age_max, 'lodging', t.lodging,
    'lodging_options', t.lodging_options)
  from public.tours t where t.id = p_tour
$$;
revoke all on function public.tour_pricing_json(uuid) from public, anon, authenticated;

-- The price of a party on a departure. Raises on a party the tour does not take.
-- Unit prices: adult = departure price + lodging surcharge; child = that ×
-- child_price_pct (adult price when the tour sets none); infants free.
create or replace function public.tour_party_price(p_departure uuid, p_adults int, p_children int, p_infants int, p_lodging int, p_single_rooms int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d public.tour_departures; t public.tours; opt jsonb := null; n_opts int;
  v_extra bigint := 0; v_single bigint := 0; v_adult bigint; v_child bigint; v_total bigint;
begin
  select * into d from public.tour_departures where id = p_departure;
  select * into t from public.tours where id = d.tour_id;
  if d.id is null or t.id is null then raise exception 'departure-unavailable'; end if;
  if p_adults is null or p_adults < 1 or coalesce(p_children, 0) < 0 or coalesce(p_infants, 0) < 0
     or p_adults + coalesce(p_children, 0) > 20 then raise exception 'invalid-seats'; end if;
  if coalesce(p_infants, 0) > p_adults or coalesce(p_infants, 0) > 10 then raise exception 'too-many-infants'; end if;
  n_opts := jsonb_array_length(t.lodging_options);
  if n_opts > 0 then
    if p_lodging is null or p_lodging < 0 or p_lodging >= n_opts then raise exception 'lodging-required'; end if;
    opt := t.lodging_options -> p_lodging;
    v_extra := coalesce((opt->>'extra')::bigint, 0);
    v_single := coalesce((opt->>'single')::bigint, 0);
  elsif p_lodging is not null then
    raise exception 'lodging-unavailable';
  end if;
  if coalesce(p_single_rooms, 0) < 0 or coalesce(p_single_rooms, 0) > p_adults then raise exception 'invalid-single-rooms'; end if;
  if coalesce(p_single_rooms, 0) > 0 and n_opts = 0 then raise exception 'lodging-unavailable'; end if;
  v_adult := d.price + v_extra;
  v_child := case when t.child_price_pct is null then v_adult else round(v_adult * t.child_price_pct / 100.0)::bigint end;
  v_total := p_adults * v_adult + coalesce(p_children, 0) * v_child + coalesce(p_single_rooms, 0) * v_single;
  return jsonb_build_object('total', v_total, 'adult_unit', v_adult, 'child_unit', v_child, 'single_unit', v_single,
    'adults', p_adults, 'children', coalesce(p_children, 0), 'infants', coalesce(p_infants, 0),
    'single_rooms', coalesce(p_single_rooms, 0), 'lodging', opt->>'name', 'lodging_index', case when opt is null then null else p_lodging end,
    'seats', p_adults + coalesce(p_children, 0));
end $$;
revoke all on function public.tour_party_price(uuid, int, int, int, int, int) from public, anon;
grant execute on function public.tour_party_price(uuid, int, int, int, int, int) to authenticated;

-- ── Reserving ────────────────────────────────────────────────────────────────
create or replace function public.tour_reserve_party(p_departure uuid, p_adults int, p_children int, p_infants int, p_lodging int,
    p_single_rooms int, p_name text, p_phone text, p_key uuid, p_expected_price bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d public.tour_departures; t public.tours; v uuid; used int; prior public.tour_reservations;
  v_operator_name text; v_snapshot jsonb; q jsonb; v_seats int;
begin
  if auth.uid() is null then raise exception 'login-required'; end if;
  if p_key is null then raise exception 'invalid-seats'; end if;
  -- The departure lock serializes availability, the quoted price and the
  -- snapshot so they all describe exactly the same accepted departure.
  select * into d from public.tour_departures where id = p_departure for update;
  select * into prior from public.tour_reservations where user_id = auth.uid() and request_key = p_key;
  if prior.id is not null then
    if (prior.departure_id, prior.adults, prior.children, prior.infants, prior.single_rooms)
       is distinct from (p_departure, p_adults, coalesce(p_children, 0), coalesce(p_infants, 0), coalesce(p_single_rooms, 0))
      then raise exception 'request-key-conflict'; end if;
    return prior.id;
  end if;
  select tr.* into t from public.tours tr join public.tour_operators o on o.id = tr.operator_id
    where tr.id = d.tour_id and tr.published and o.status = 'approved';
  if d.id is null or d.status <> 'open' or d.starts_at <= now() or t.id is null then raise exception 'departure-unavailable'; end if;
  q := public.tour_party_price(p_departure, p_adults, p_children, p_infants, p_lodging, p_single_rooms);
  v_seats := (q->>'seats')::int;
  select coalesce(sum(seats), 0) into used from public.tour_reservations
    where departure_id = d.id and status in ('requested', 'confirmed', 'completed');
  if used + v_seats > d.capacity then raise exception 'tour-sold-out'; end if;
  if p_expected_price is distinct from (q->>'total')::bigint then raise exception 'price-changed'; end if;
  select name into v_operator_name from public.tour_operators where id = t.operator_id;

  v_snapshot := jsonb_build_object(
    'tour_id', t.id, 'title', t.title, 'destination', t.destination,
    'description', t.description, 'meeting_point', t.meeting_point,
    'operator_name', v_operator_name, 'summary', t.summary,
    'cover_url', t.cover_url, 'gallery', to_jsonb(t.gallery),
    'highlights', to_jsonb(t.highlights), 'schedule', t.schedule,
    'includes', to_jsonb(t.includes), 'excludes', to_jsonb(t.excludes),
    'transport', t.transport, 'start_point', t.start_point,
    'child_policy', t.child_policy, 'cancel_policy', t.cancel_policy,
    'notes', t.notes, 'pricing', public.tour_pricing_json(t.id), 'party', q,
    'departure', jsonb_build_object('id', d.id, 'starts_at', d.starts_at,
      'ends_at', d.ends_at, 'price', d.price, 'capacity', d.capacity));
  insert into public.tour_reservations(departure_id, user_id, request_key, seats, adults, children, infants, lodging_option, single_rooms,
      price_breakdown, guest_name, phone, total_price, tour_snapshot)
    values(d.id, auth.uid(), p_key, v_seats, p_adults, coalesce(p_children, 0), coalesce(p_infants, 0), q->>'lodging', coalesce(p_single_rooms, 0),
      q, btrim(p_name), btrim(p_phone), (q->>'total')::bigint, v_snapshot)
    returning id into v;
  return v;
end $$;
revoke all on function public.tour_reserve_party(uuid, int, int, int, int, int, text, text, uuid, bigint) from public, anon;
grant execute on function public.tour_reserve_party(uuid, int, int, int, int, int, text, text, uuid, bigint) to authenticated;

-- The original entry point: a party of adults, the first lodging standard.
create or replace function public.tour_reserve(p_departure uuid, p_seats int, p_name text, p_phone text, p_key uuid, p_expected_price bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_lodging int;
begin
  if p_seats is null or p_seats not between 1 and 20 then raise exception 'invalid-seats'; end if;
  select case when jsonb_array_length(t.lodging_options) > 0 then 0 end into v_lodging
    from public.tour_departures d join public.tours t on t.id = d.tour_id where d.id = p_departure;
  return public.tour_reserve_party(p_departure, p_seats, 0, 0, v_lodging, 0, p_name, p_phone, p_key, p_expected_price);
end $$;
revoke all on function public.tour_reserve(uuid, int, text, text, uuid, bigint) from public, anon;
grant execute on function public.tour_reserve(uuid, int, text, text, uuid, bigint) to authenticated;

-- ── Operators edit pricing ───────────────────────────────────────────────────
create or replace function public.tour_update_pricing(p_tour uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.tours; v jsonb := coalesce(p, '{}'::jsonb); v_opts jsonb;
  v_pct int := nullif(v->>'child_price_pct', '')::int;
  v_min int := nullif(v->>'child_age_min', '')::int;
  v_max int := nullif(v->>'child_age_max', '')::int;
begin
  select * into t from public.tours where id = p_tour;
  if t.id is null or not public.tour_can_manage(t.operator_id) then raise exception 'not-your-operator'; end if;
  if v_min is not null and v_max is not null and v_min > v_max then raise exception 'invalid-child-ages'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'name', left(btrim(e->>'name'), 80),
      'extra', greatest(0, least(50000000, coalesce(nullif(e->>'extra', '')::bigint, 0))),
      'single', greatest(0, least(50000000, coalesce(nullif(e->>'single', '')::bigint, 0)))) order by n), '[]'::jsonb)
    into v_opts
    from jsonb_array_elements(case when jsonb_typeof(v->'lodging_options') = 'array' then v->'lodging_options' else '[]'::jsonb end)
      with ordinality as s(e, n)
    where jsonb_typeof(e) = 'object' and char_length(btrim(coalesce(e->>'name', ''))) >= 2 and n <= 5;
  update public.tours set
    tour_code = nullif(left(btrim(coalesce(v->>'tour_code', '')), 30), ''),
    child_price_pct = v_pct, child_age_min = v_min, child_age_max = v_max,
    lodging = nullif(left(btrim(coalesce(v->>'lodging', '')), 1000), ''),
    lodging_options = v_opts
  where id = p_tour;
  perform public.admin_log('tour.pricing_updated', 'tours', p_tour::text);
end $$;
revoke all on function public.tour_update_pricing(uuid, jsonb) from public, anon;
grant execute on function public.tour_update_pricing(uuid, jsonb) to authenticated;

-- ── Daily departures ─────────────────────────────────────────────────────────
-- One departure a day (optionally only on some ISO weekdays, 1 = Monday) from
-- p_from to p_to at p_time Vietnam time, lasting p_minutes. Days that already
-- have a departure at that time, and past times, are skipped. Returns how many
-- were opened.
create or replace function public.tour_create_daily_departures(p_tour uuid, p_from date, p_to date, p_time time, p_minutes int,
    p_capacity int, p_price bigint, p_guide uuid default null, p_weekdays int[] default null) returns int
language plpgsql security definer set search_path = '' as $$
declare t public.tours; day date; v_start timestamptz; n int := 0;
begin
  select * into t from public.tours where id = p_tour;
  if t.id is null or not public.tour_can_manage(t.operator_id) then raise exception 'not-your-operator'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 92 then raise exception 'invalid-dates'; end if;
  if p_minutes is null or p_minutes not between 30 and 30 * 24 * 60 then raise exception 'invalid-dates'; end if;
  if p_guide is not null and not exists(select 1 from public.tour_members where operator_id = t.operator_id and user_id = p_guide and role = 'guide')
    then raise exception 'invalid-guide'; end if;
  for day in select generate_series(p_from, p_to, interval '1 day')::date loop
    continue when p_weekdays is not null and not (extract(isodow from day)::int = any(p_weekdays));
    v_start := (day + p_time) at time zone 'Asia/Ho_Chi_Minh';
    continue when v_start <= now();
    continue when exists(select 1 from public.tour_departures x where x.tour_id = p_tour and x.starts_at = v_start);
    insert into public.tour_departures(tour_id, starts_at, ends_at, capacity, price, guide_id)
      values(p_tour, v_start, v_start + make_interval(mins => p_minutes), p_capacity, p_price, p_guide);
    n := n + 1;
  end loop;
  perform public.admin_log('tour.departures_created', 'tours', p_tour::text, jsonb_build_object('count', n, 'from', p_from, 'to', p_to));
  return n;
end $$;
revoke all on function public.tour_create_daily_departures(uuid, date, date, time, int, int, bigint, uuid, int[]) from public, anon;
grant execute on function public.tour_create_daily_departures(uuid, date, date, time, int, int, bigint, uuid, int[]) to authenticated;

-- ── What travellers read ─────────────────────────────────────────────────────
-- The catalogue also feeds the tour search on Explore: up to 500 open
-- departures, and a tour without its own cover shows its first photo.
create or replace function public.tour_detail(p_tour uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'id', t.id, 'title', t.title, 'destination', t.destination, 'description', t.description,
    'meeting_point', t.meeting_point, 'operator_name', o.name, 'summary', t.summary,
    'cover_url', t.cover_url, 'gallery', to_jsonb(t.gallery), 'highlights', to_jsonb(t.highlights),
    'schedule', t.schedule, 'includes', to_jsonb(t.includes), 'excludes', to_jsonb(t.excludes),
    'transport', t.transport, 'start_point', t.start_point, 'child_policy', t.child_policy,
    'cancel_policy', t.cancel_policy, 'notes', t.notes, 'pricing', public.tour_pricing_json(t.id),
    'departures', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'starts_at', d.starts_at, 'ends_at', d.ends_at, 'price', d.price,
          'capacity', d.capacity, 'available', public.tour_seats_left(d.id)) order by d.starts_at)
      from public.tour_departures d where d.tour_id = t.id and d.status = 'open' and d.starts_at > now()), '[]'::jsonb))
    || private.review_summary('tour', t.id::text)
  from public.tours t join public.tour_operators o on o.id = t.operator_id
  where t.id = p_tour and t.published and o.status = 'approved'
$$;

create or replace function public.tour_catalog() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(q) || private.review_summary('tour', q.tour_id::text)), '[]'::jsonb) from (
    select d.id, t.id as tour_id, d.starts_at, d.ends_at, d.price, d.capacity, t.title, t.description, t.destination, t.meeting_point,
      o.name as operator_name, t.summary, coalesce(t.cover_url, t.gallery[1]) as cover_url, t.highlights[1:3] as highlights, t.transport,
      public.tour_seats_left(d.id) as available, public.tour_pricing_json(t.id) as pricing
    from public.tour_departures d join public.tours t on t.id = d.tour_id join public.tour_operators o on o.id = t.operator_id
    where d.status = 'open' and d.starts_at > now() and t.published and o.status = 'approved' order by d.starts_at limit 500
  ) q
$$;

-- Guides see the party make-up (children, infants) and lodging, still no phones.
create or replace function public.tour_guide_manifest() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(q),'[]'::jsonb) from (
    select d.id,d.starts_at,d.ends_at,t.title,t.meeting_point,o.name as operator_name,o.phone as operator_phone,
      coalesce((select jsonb_agg(jsonb_build_object('name',b.guest_name,'seats',b.seats,'children',b.children,'infants',b.infants,
          'lodging',b.lodging_option,'single_rooms',b.single_rooms)) from public.tour_reservations b
        where b.departure_id=d.id and b.status='confirmed'),'[]'::jsonb) as guests
    from public.tour_departures d join public.tours t on t.id=d.tour_id
    join public.tour_members m on m.operator_id=t.operator_id and m.user_id=d.guide_id and m.role='guide'
    join public.tour_operators o on o.id=t.operator_id
    where d.guide_id=auth.uid() and o.status='approved' and d.ends_at>=now() order by d.starts_at
  ) q
$$;
revoke all on function public.tour_guide_manifest() from public, anon;
grant execute on function public.tour_guide_manifest() to authenticated;

notify pgrst, 'reload schema';
