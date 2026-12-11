-- FoodTrip-owned simulation inventory. Reservations persist in the normal bus
-- tables, but simulated fares never enter bank payments, payouts or refunds.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

alter table public.bus_operators add column is_simulated boolean not null default false;
alter table public.bus_operators add column simulation_key text unique;
alter table public.bus_operators alter column applicant_id drop not null;
alter table public.bus_operators add constraint bus_operator_system_owner
  check (applicant_id is not null or is_simulated);
alter table public.bus_operators add constraint bus_operator_simulation_key
  check (is_simulated = (simulation_key is not null));
alter table public.bus_tickets add column is_simulated boolean generated always as
  (coalesce((snapshot->'operator'->>'is_simulated')::boolean, false)) stored;

-- Only administrators manage FoodTrip's simulated fleets. Partner tenants keep
-- their existing owner/staff permissions.
create or replace function private.bus_role(p_operator uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when o.is_simulated and public.is_admin() then 'owner'
    else (select m.role from public.bus_members m where m.operator_id=o.id and m.user_id=auth.uid()) end
  from public.bus_operators o where o.id=p_operator and o.status='approved'
$$;

-- This private function is also the daily inventory job. It inserts missing
-- departures only: it never clears seats, edits tickets or reopens paused routes.
create function private.refresh_simulated_buses() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record; leg record; op uuid; vehicle uuid; route uuid; v_layout jsonb;
  v_kind text; v_seats int; v_depart timestamptz; v_day date; v_time time;
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; v_created int := 0; v_n int;
begin
  perform pg_advisory_xact_lock(hashtext('foodtrip-simulated-buses'));
  for r in select * from (values
    ('north','FoodTrip Bắc Bộ','hanoi','Hà Nội','sapa','Sa Pa',360,280000,'sleeper'),
    ('north','FoodTrip Bắc Bộ','hanoi','Hà Nội','ninh-binh','Ninh Bình',120,150000,'limousine'),
    ('north','FoodTrip Bắc Bộ','hanoi','Hà Nội','ha-long','Hạ Long',180,200000,'limousine'),
    ('central','FoodTrip Miền Trung','da-nang','Đà Nẵng','hue','Huế',150,160000,'seat'),
    ('central','FoodTrip Miền Trung','da-nang','Đà Nẵng','hoi-an','Hội An',60,90000,'limousine'),
    ('south','FoodTrip Nam Bộ','ho-chi-minh-city','TP. Hồ Chí Minh','da-lat','Đà Lạt',420,320000,'cabin'),
    ('south','FoodTrip Nam Bộ','ho-chi-minh-city','TP. Hồ Chí Minh','vung-tau','Vũng Tàu',150,180000,'limousine'),
    ('south','FoodTrip Nam Bộ','ho-chi-minh-city','TP. Hồ Chí Minh','can-tho','Cần Thơ',240,190000,'sleeper')
  ) as x(region,brand,from_stop,from_name,to_stop,to_name,minutes,price,kind) loop
    insert into public.bus_operators(name,phone,address,description,status,commission_pct,is_simulated,simulation_key)
      values(r.brand||' · Giả lập','0000000000','FoodTrip · hệ thống nhà xe giả lập',
        'Nhà xe giả lập do FoodTrip tạo. Không vận chuyển hành khách, không thu tiền thật.',
        'approved',0,true,'foodtrip-'||r.region)
      on conflict (simulation_key) do nothing;
    select id into op from public.bus_operators where simulation_key='foodtrip-'||r.region and status='approved';
    if op is null then continue; end if;
    for leg in select r.from_stop as origin,r.from_name as origin_name,r.to_stop as destination,r.to_name as destination_name
      union all select r.to_stop,r.to_name,r.from_stop,r.from_name loop
      v_kind := r.kind;
      select id into vehicle from public.bus_vehicles
        where operator_id=op and name=leg.origin_name||' → '||leg.destination_name limit 1;
      if vehicle is null then
        -- A distinct coach per direction, with room between its two departures.
        select jsonb_build_object('decks',case when v_kind in ('sleeper','cabin') then 2 else 1 end,
          'rows',case v_kind when 'sleeper' then 7 when 'cabin' then 6 when 'seat' then 7 else 4 end,
          'cols',case when v_kind='seat' then 5 else 3 end,
          'seats',jsonb_agg(jsonb_build_object('code',
            case when v_kind in ('sleeper','cabin') then case when deck=0 then 'A' else 'B' end else '' end || lpad(num::text,2,'0'),
            'deck',deck,'row',row,'col',col) order by deck,row,col)) into v_layout
        from (select deck,row,col,row_number() over(partition by deck order by row,col) as num
          from generate_series(0,case when v_kind in ('sleeper','cabin') then 1 else 0 end) deck,
            generate_series(0,case v_kind when 'sleeper' then 6 when 'cabin' then 5 when 'seat' then 6 else 3 end) row,
            generate_series(0,case when v_kind='seat' then 4 else 2 end) col
          where case v_kind when 'sleeper' then not(row=6 and col=1)
            when 'cabin' then col<>1 and not(row=5 and col=2)
            when 'seat' then col<>2 or row=6 else row=3 or col<>1 end) seats;
        v_seats := private.bus_layout_seats(v_layout);
        insert into public.bus_vehicles(operator_id,name,kind,layout,seat_count)
          values(op,leg.origin_name||' → '||leg.destination_name,v_kind,v_layout,v_seats) returning id into vehicle;
      end if;
      select id into route from public.bus_routes
        where operator_id=op and from_stop=leg.origin and to_stop=leg.destination limit 1;
      if route is null then
        insert into public.bus_routes(operator_id,from_stop,from_name,to_stop,to_name,pickup,dropoff,duration_minutes,free_cancel_hours,note,published)
          values(op,leg.origin,leg.origin_name,leg.destination,leg.destination_name,
            'Điểm đón giả lập · '||leg.origin_name,'Điểm trả giả lập · '||leg.destination_name,
            r.minutes,24,'Chuyến xe giả lập FoodTrip. Giá minh hoạ, không có xe đón khách và không chuyển tiền thật.',true)
          returning id into route;
      end if;
      if not exists(select 1 from public.bus_routes where id=route and published)
        or not exists(select 1 from public.bus_vehicles where id=vehicle and active) then continue; end if;
      for v_day in select generate_series(v_today::timestamp,(v_today+30)::timestamp,interval '1 day')::date loop
        foreach v_time in array array['07:00'::time,'17:00'::time] loop
          v_depart := (v_day+v_time) at time zone 'Asia/Ho_Chi_Minh';
          if v_depart <= now()+interval '15 minutes' then continue; end if;
          insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count)
            select route,id,v_depart,r.price,layout,seat_count from public.bus_vehicles where id=vehicle
            on conflict(route_id,departs_at) do nothing;
          get diagnostics v_n = row_count;
          v_created := v_created+v_n;
        end loop;
      end loop;
    end loop;
  end loop;
  return jsonb_build_object('created',v_created,
    'operators',(select count(*) from public.bus_operators where is_simulated),
    'routes',(select count(*) from public.bus_routes br join public.bus_operators o on o.id=br.operator_id where o.is_simulated and br.published),
    'upcoming',(select count(*) from public.bus_trips t join public.bus_routes br on br.id=t.route_id join public.bus_operators o on o.id=br.operator_id
      where o.is_simulated and o.status='approved' and br.published and t.status='open' and t.departs_at>now()),
    'through',v_today+30);
end $$;
revoke all on function private.refresh_simulated_buses() from public,anon,authenticated,service_role;

create function public.admin_refresh_simulated_buses() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return private.refresh_simulated_buses();
end $$;
revoke all on function public.admin_refresh_simulated_buses() from public,anon;
grant execute on function public.admin_refresh_simulated_buses() to authenticated;

-- The seat hold is real database state; the payment is only a simulation.
create function public.bus_confirm_simulated_payment(p_ticket uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.bus_tickets;
begin
  select * into k from public.bus_tickets where id=p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if not k.is_simulated then raise exception 'not-simulated-ticket' using errcode='22023'; end if;
  if k.status='confirmed' and k.payment_status='paid' then return private.bus_ticket_json(k); end if;
  if k.status<>'held' or k.hold_until<=now() or (k.snapshot->>'departs_at')::timestamptz<=now() then
    raise exception 'hold-expired' using errcode='22023'; end if;
  update public.bus_tickets set status='confirmed',payment_status='paid',paid_at=now(),payment_txn_ref='SIMULATED',hold_until=null
    where id=k.id returning * into k;
  perform public.notify(k.user_id,'bus.simulated','Đã xác nhận vé xe giả lập FoodTrip',
    'Ghế '||array_to_string(k.seats,', ')||'. Không thu tiền thật, không có xe đón khách.', '/bus/ticket/'||k.id,k.id::text);
  return private.bus_ticket_json(k);
end $$;
revoke all on function public.bus_confirm_simulated_payment(uuid) from public,anon;
grant execute on function public.bus_confirm_simulated_payment(uuid) to authenticated;

-- Keep the existing production processor unchanged behind a private boundary.
-- No simulated ticket can be settled through a real bank webhook.
alter function public.apply_sepay_transfer(jsonb,text,boolean) rename to apply_sepay_transfer_live;
alter function public.apply_sepay_transfer_live(jsonb,text,boolean) set schema private;
revoke all on function private.apply_sepay_transfer_live(jsonb,text,boolean) from public,anon,authenticated,service_role;
create function public.apply_sepay_transfer(p_tx jsonb,p_expected_account text,p_mock boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  v_code := substring(upper(coalesce(p_tx->>'code','')||' '||coalesce(p_tx->>'content','')||' '||coalesce(p_tx->>'description','')) from 'FT[A-Z0-9]{10}');
  if exists(select 1 from public.bus_tickets where payment_code=v_code and is_simulated) then
    return jsonb_build_object('success',true,'outcome','simulation-ticket','kind','bus','mock',p_mock);
  end if;
  return private.apply_sepay_transfer_live(p_tx,p_expected_account,p_mock);
end $$;
revoke all on function public.apply_sepay_transfer(jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.apply_sepay_transfer(jsonb,text,boolean) to service_role;

create or replace function private.bus_trip_json(t public.bus_trips) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'departs_at', t.departs_at,
    'arrives_at', t.departs_at + make_interval(mins => r.duration_minutes),
    'price', t.price, 'status', t.status, 'seat_count', t.seat_count,
    'seats_left', t.seat_count - (select count(*) from public.bus_ticket_seats s where s.trip_id = t.id),
    'route', jsonb_build_object('id', r.id, 'from_stop', r.from_stop, 'from_name', r.from_name, 'to_stop', r.to_stop, 'to_name', r.to_name,
      'pickup', r.pickup, 'dropoff', r.dropoff, 'duration_minutes', r.duration_minutes, 'free_cancel_hours', r.free_cancel_hours, 'note', r.note),
    'vehicle', jsonb_build_object('name', v.name, 'kind', v.kind),
    'operator', jsonb_build_object('is_simulated', o.is_simulated, 'id', o.id, 'name', o.name, 'phone', o.phone),
    'payment', jsonb_build_object('online', o.pay_online, 'direct', o.pay_direct))
  from public.bus_routes r join public.bus_vehicles v on v.id = t.vehicle_id join public.bus_operators o on o.id = r.operator_id
  where r.id = t.route_id
$$;

create or replace function private.bus_ticket_json(k public.bus_tickets) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('is_simulated', k.is_simulated, 'id', k.id, 'seats', to_jsonb(k.seats), 'passenger_name', k.passenger_name, 'phone', k.phone,
    'total_price', k.total_price, 'payment_method', k.payment_method, 'status', k.status, 'payment_status', k.payment_status,
    'payment_code', k.payment_code, 'hold_until', k.hold_until, 'paid_at', k.paid_at, 'cancelled_at', k.cancelled_at,
    'cancel_reason', k.cancel_reason, 'refund_amount', k.refund_amount, 'refunded_at', k.refunded_at,
    'refund_account_set', k.refund_account is not null, 'created_at', k.created_at, 'trip', k.snapshot,
    'free_cancel_until', (k.snapshot->>'departs_at')::timestamptz - make_interval(hours => coalesce((k.snapshot->'route'->>'free_cancel_hours')::int, 0)))
$$;

create or replace function public.bus_reserve(p_trip uuid, p_seats text[], p_name text, p_phone text, p_method text, p_key uuid, p_expected_total bigint) returns jsonb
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
  if p_method = 'direct' and not coalesce((v_trip->'operator'->>'is_simulated')::boolean,false) then
    perform private.bus_notify_operator((v_trip->'operator'->>'id')::uuid, 'bus.ticket', 'Vé mới: ' || array_to_string(v_seats, ', '),
      btrim(p_name) || ' · ' || (v_trip->'route'->>'from_name') || ' → ' || (v_trip->'route'->>'to_name') || ' ' ||
      to_char(t.departs_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') || '. Khách trả ' || public.vnd(v_total) || ' khi lên xe.', k.id::text);
    perform public.notify(auth.uid(), 'bus.confirmed', 'Đã giữ ghế ' || array_to_string(v_seats, ', '),
      (v_trip->'route'->>'from_name') || ' → ' || (v_trip->'route'->>'to_name') || ' ' || to_char(t.departs_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') ||
      '. Thanh toán ' || public.vnd(v_total) || ' cho nhà xe khi lên xe. Mã vé ' || k.payment_code || '.', '/bus/ticket/' || k.id, k.id::text);
  end if;
  if p_method='direct' and k.is_simulated then
    perform public.notify(k.user_id,'bus.simulated','Đã đặt vé xe giả lập FoodTrip',
      'Ghế '||array_to_string(k.seats,', ')||'. Không thu tiền thật, không có xe đón khách.','/bus/ticket/'||k.id,k.id::text);
  end if;
  return private.bus_ticket_json(k);
end $$;

create or replace function public.bus_cancel_ticket(p_ticket uuid, p_reason text, p_bank text, p_account text, p_holder text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.bus_tickets; q jsonb; v_refund bigint;
begin
  select * into k from public.bus_tickets where id = p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode = '42501'; end if;
  q := private.bus_refund_for(k);
  if not (q->>'cancellable')::boolean then raise exception 'too-late' using errcode = '22023'; end if;
  v_refund := (q->>'refund')::bigint;
  if k.is_simulated then
    update public.bus_tickets set status='cancelled',cancelled_at=now(),cancel_reason=left(nullif(btrim(p_reason),''),500),
      refund_amount=v_refund,payment_status=case when v_refund>0 then 'refunded' else payment_status end,
      refund_reference=case when v_refund>0 then 'SIMULATED' end,
      refunded_at=case when v_refund>0 then now() end where id=k.id returning * into k;
    delete from public.bus_ticket_seats where ticket_id=k.id;
    return private.bus_ticket_json(k);
  end if;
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

create or replace function private.bus_settleable(p_operator uuid, p_until date) returns table (id uuid, amount bigint, online boolean)
language sql stable security definer set search_path = '' as $$
  select k.id, k.total_price - k.refund_amount, k.payment_method = 'online'
  from public.bus_tickets k join public.bus_trips t on t.id = k.trip_id join public.bus_routes r on r.id = t.route_id
  where not k.is_simulated and r.operator_id = p_operator and k.settlement_id is null and k.payment_status = 'paid'
    and coalesce(k.payment_txn_ref, '') <> 'DEMO' and k.total_price > k.refund_amount
    and k.status in ('boarded', 'no_show', 'cancelled', 'confirmed')
    and (t.departs_at at time zone 'Asia/Ho_Chi_Minh')::date <= p_until and t.departs_at < now()
$$;

create or replace function public.admin_list_bus_operators(p_status text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'phone', o.phone, 'address', o.address, 'license_no', o.license_no,
      'is_simulated', o.is_simulated, 'description', o.description, 'status', o.status, 'review_note', o.review_note, 'commission_pct', o.commission_pct, 'created_at', o.created_at,
      'applicant_email', u.email,
      'routes', (select count(*) from public.bus_routes r where r.operator_id = o.id and r.published),
      'upcoming', (select count(*) from public.bus_trips t join public.bus_routes r on r.id = t.route_id where r.operator_id = o.id and t.status = 'open' and t.departs_at > now()))
    order by o.created_at desc)
    from public.bus_operators o left join auth.users u on u.id = o.applicant_id
    where p_status is null or o.status = p_status), '[]'::jsonb);
end $$;

create or replace function public.admin_set_bus_operator(p_operator uuid, p_status text, p_note text, p_commission numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.bus_operators;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  if p_status not in ('approved', 'rejected', 'suspended') then raise exception 'invalid-status' using errcode = '22023'; end if;
  update public.bus_operators set status = p_status, review_note = left(coalesce(p_note, ''), 2000), reviewed_at = now(),
    commission_pct = case when is_simulated then 0 else coalesce(p_commission, commission_pct) end
    where id = p_operator returning * into o;
  if o.id is null then raise exception 'not-found' using errcode = 'P0002'; end if;
  if p_status = 'approved' and not o.is_simulated then
    insert into public.bus_members (operator_id, user_id, role) values (o.id, o.applicant_id, 'owner') on conflict (operator_id, user_id) do update set role = 'owner';
  end if;
  if o.applicant_id is not null then
  perform public.notify(o.applicant_id, 'bus.operator', case p_status when 'approved' then 'Nhà xe ' || o.name || ' đã được duyệt'
      when 'rejected' then 'Hồ sơ nhà xe chưa được duyệt' else 'Nhà xe ' || o.name || ' tạm ngừng bán vé' end,
    coalesce(nullif(p_note, ''), case p_status when 'approved' then 'Bạn có thể thêm xe, tuyến và lịch chạy để mở bán vé.' else 'Liên hệ FoodTrip để biết thêm.' end),
    '/partner/bus', o.id::text);
  end if;
end $$;

create or replace function public.bus_my_operators() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('is_simulated', o.is_simulated, 'id', o.id, 'name', o.name, 'status', o.status, 'review_note', o.review_note,
      'role', coalesce(case when o.is_simulated and public.is_admin() then 'owner' end, m.role, case when o.applicant_id = auth.uid() then 'applicant' end),
      'phone', o.phone, 'address', o.address, 'commission_pct', o.commission_pct,
      'payment', jsonb_build_object('online', o.pay_online, 'direct', o.pay_direct),
      'payout', case when m.role = 'owner' then jsonb_build_object('bank', o.payout_bank, 'account', o.payout_account, 'holder', o.payout_holder) end)
    order by o.created_at desc), '[]'::jsonb)
  from public.bus_operators o left join public.bus_members m on m.operator_id = o.id and m.user_id = auth.uid()
  where m.user_id is not null or o.applicant_id = auth.uid() or (o.is_simulated and public.is_admin())
$$;

select private.refresh_simulated_buses();
select cron.schedule('ft-refresh-simulated-buses','10 17 * * *','select private.refresh_simulated_buses()');
notify pgrst,'reload schema';
commit;
