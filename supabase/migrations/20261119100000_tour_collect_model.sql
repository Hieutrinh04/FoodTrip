-- FoodTrip collects tour payments on the operator's behalf (terms version 3).
--
-- Until now operators took the money themselves and FoodTrip invoiced them a
-- commission (terms version 2). From version 3 the traveller pays FoodTrip by
-- SePay transfer and FoodTrip pays the operator the price less commission.
-- An operator switches by accepting version 3 and giving a payout account;
-- until both are done its travellers are not offered online payment, so no
-- operator is moved to the new model without agreeing to it.
--
-- Settlements cover both: a reservation paid through FoodTrip counts towards
-- what FoodTrip owes the operator; one the operator collected under version 2
-- still counts towards the commission the operator owes. The statement's net
-- is "paid through FoodTrip − commission on everything": positive means
-- FoodTrip pays the operator, negative means the operator owes FoodTrip.

-- Tour settlements made before this stored the commission the operator owed as
-- a positive net. With FoodTrip collecting, net is signed from FoodTrip's side
-- (positive: FoodTrip pays), so those rows become negative. No tour was paid
-- through FoodTrip before this migration, so every earlier tour net was commission.
update public.settlements set net = -commission where kind = 'tour' and net = commission and commission > 0;

insert into public.partner_terms (version, kind, commission_pct, payout_days, summary) values (3, 'tour', 10, 7,
'Du khách đặt tour trên FoodTrip và thanh toán cho FoodTrip bằng chuyển khoản sau khi đơn vị tổ chức tour xác nhận chỗ. FoodTrip giữ khoản tiền này và chuyển cho đơn vị sau khi tour hoàn thành, trừ hoa hồng 10% trên giá trị mỗi đơn hoàn thành; bảng đối soát được lập định kỳ và FoodTrip chuyển tiền trong 7 ngày kể từ khi lập. Đơn vị xác nhận hoặc từ chối yêu cầu trong 48 giờ và chịu trách nhiệm thực hiện tour đúng lịch trình, giá và dịch vụ đã đăng. Khi đơn vị huỷ chuyến đã được thanh toán, du khách được hoàn đủ tiền; du khách tự huỷ trước giờ khởi hành ít nhất 48 giờ cũng được hoàn đủ. Đơn vị khai báo tài khoản ngân hàng nhận tiền đúng tên tổ chức hoặc cá nhân đã đăng ký. Đơn vị cam kết có giấy phép kinh doanh lữ hành hoặc giấy tờ phù hợp với loại hình tour theo quy định, hướng dẫn viên có thẻ khi pháp luật yêu cầu. Mỗi bên có thể chấm dứt hợp tác với thông báo trước 30 ngày; các chuyến đã nhận khách và tiền vẫn được thực hiện hoặc hoàn tiền đầy đủ.')
on conflict (version) do nothing;

create table if not exists public.tour_operator_payouts (
  operator_id uuid primary key references public.tour_operators (id) on delete cascade,
  bank_name text not null check (char_length(btrim(bank_name)) between 2 and 100),
  account_number text not null check (account_number ~ '^[0-9]{6,20}$'),
  account_holder text not null check (char_length(btrim(account_holder)) between 2 and 200),
  updated_at timestamptz not null default now()
);
alter table public.tour_operator_payouts enable row level security;
revoke all on public.tour_operator_payouts from anon, authenticated;
grant select on public.tour_operator_payouts to authenticated;
drop policy if exists tour_operator_payouts_read on public.tour_operator_payouts;
create policy tour_operator_payouts_read on public.tour_operator_payouts for select to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.tour_members m
    where m.operator_id = tour_operator_payouts.operator_id and m.user_id = (select auth.uid()) and m.role = 'owner'));

-- Only the owner sets where the money goes.
create or replace function public.tour_set_payout(p_operator uuid, p_bank text, p_account text, p_holder text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.tour_members m join public.tour_operators o on o.id = m.operator_id
    where m.operator_id = p_operator and m.user_id = auth.uid() and m.role = 'owner' and o.status = 'approved') then
    raise exception 'owners-only' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_bank, ''))) < 2 or coalesce(p_account, '') !~ '^[0-9]{6,20}$' or char_length(btrim(coalesce(p_holder, ''))) < 2 then
    raise exception 'payout-account-invalid' using errcode = '22023';
  end if;
  insert into public.tour_operator_payouts (operator_id, bank_name, account_number, account_holder)
  values (p_operator, btrim(p_bank), p_account, upper(btrim(p_holder)))
  on conflict (operator_id) do update set bank_name = excluded.bank_name, account_number = excluded.account_number,
    account_holder = excluded.account_holder, updated_at = now();
  perform public.admin_log('tour.payout_account', 'tour_operators', p_operator::text);
end $$;
revoke all on function public.tour_set_payout(uuid, text, text, text) from public, anon;
grant execute on function public.tour_set_payout(uuid, text, text, text) to authenticated;

-- Whether the operator's travellers may pay through FoodTrip.
create or replace function public.tour_collects_online(p_operator uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select o.terms_version >= 3 from public.tour_operators o where o.id = p_operator), false)
     and exists (select 1 from public.tour_operator_payouts x where x.operator_id = p_operator)
$$;
revoke all on function public.tour_collects_online(uuid) from public, anon;
grant execute on function public.tour_collects_online(uuid) to authenticated;

-- A transfer for an operator still on the old model is recorded but not applied.
create or replace function private.tour_payment_allowed(p_reservation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.tour_collects_online(t.operator_id)
  from public.tour_reservations r join public.tour_departures d on d.id = r.departure_id join public.tours t on t.id = d.tour_id
  where r.id = p_reservation
$$;
revoke all on function private.tour_payment_allowed(uuid) from public, anon, authenticated;

-- Settleable: completed, not yet settled, not a test payment, not refunded.
create or replace function public.tour_settleable(p_operator uuid, p_until date) returns setof public.tour_reservations
language sql stable security definer set search_path = '' as $$
  select r.* from public.tour_reservations r
    join public.tour_departures d on d.id = r.departure_id join public.tours t on t.id = d.tour_id
  where t.operator_id = p_operator and r.status = 'completed' and r.settlement_id is null
    and r.payment_status in ('paid', 'unpaid') and coalesce(r.payment_txn_ref, '') <> 'DEMO'
    and (d.ends_at at time zone 'Asia/Ho_Chi_Minh')::date <= p_until
$$;
revoke all on function public.tour_settleable(uuid, date) from public, anon, authenticated;

create or replace function public.admin_create_settlement(p_kind text, p_target uuid, p_until date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_pct numeric; v_count int; v_gross bigint; v_paid bigint := 0; v_commission bigint;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  if p_kind not in ('stay', 'tour') then raise exception 'invalid-kind' using errcode = '22023'; end if;
  if p_until is null or p_until > (now() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'invalid-dates' using errcode = '22023'; end if;
  v_pct := public.partner_commission_pct(p_kind, p_target);
  if p_kind = 'stay' then
    select count(*), coalesce(sum(total_price), 0) into v_count, v_gross from public.stay_settleable(p_target, p_until);
  else
    select count(*), coalesce(sum(total_price), 0), coalesce(sum(total_price) filter (where payment_status = 'paid'), 0)
      into v_count, v_gross, v_paid from public.tour_settleable(p_target, p_until);
  end if;
  if v_count = 0 then raise exception 'nothing-to-settle' using errcode = '22023'; end if;
  v_commission := round(v_gross * v_pct / 100);
  insert into public.settlements (kind, property_id, operator_id, period_end, item_count, gross, commission_pct, commission, net, created_by)
    values (p_kind, case when p_kind = 'stay' then p_target end, case when p_kind = 'tour' then p_target end, p_until,
      v_count, v_gross, v_pct, v_commission, case when p_kind = 'stay' then v_gross - v_commission else v_paid - v_commission end, auth.uid())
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
        'commission', round(sum(b.total_price) * pct / 100), 'net', sum(b.total_price) - round(sum(b.total_price) * pct / 100),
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

create or replace function public.operator_statement(p_operator uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_pct numeric; v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; r jsonb;
begin
  if not (public.is_admin() or public.tour_can_manage(p_operator)) then raise exception 'not-your-operator' using errcode = '42501'; end if;
  v_pct := public.partner_commission_pct('tour', p_operator);
  select jsonb_build_object(
    'commission_pct', v_pct,
    'collects_online', public.tour_collects_online(p_operator),
    'unsettled', (select jsonb_build_object('count', count(*), 'gross', coalesce(sum(total_price), 0),
        'paid', coalesce(sum(total_price) filter (where payment_status = 'paid'), 0),
        'commission', coalesce(round(sum(total_price) * v_pct / 100), 0),
        'net', coalesce(sum(total_price) filter (where payment_status = 'paid'), 0) - coalesce(round(sum(total_price) * v_pct / 100), 0))
      from public.tour_settleable(p_operator, v_today)),
    'upcoming', (select jsonb_build_object('count', count(*), 'gross', coalesce(sum(r.total_price), 0),
        'paid', coalesce(sum(r.total_price) filter (where r.payment_status = 'paid'), 0))
      from public.tour_reservations r join public.tour_departures d on d.id = r.departure_id join public.tours t on t.id = d.tour_id
      where t.operator_id = p_operator and r.status in ('requested', 'confirmed')),
    'settlements', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc) from (select * from public.settlements where operator_id = p_operator order by created_at desc limit 24) s), '[]'::jsonb))
  into r;
  return r;
end $$;
revoke all on function public.operator_statement(uuid) from public, anon;
grant execute on function public.operator_statement(uuid) to authenticated;

-- The traveller's list says whether each reservation can be paid online.
create or replace function public.tour_my_reservations() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(q),'[]'::jsonb) from (
    select b.*, d.tour_id,
      coalesce(nullif(b.tour_snapshot->>'title',''),t.title) as title,
      coalesce(nullif(b.tour_snapshot->>'meeting_point',''),t.meeting_point) as meeting_point,
      coalesce(nullif(b.tour_snapshot->>'operator_name',''),o.name) as operator_name,
      coalesce(nullif(b.tour_snapshot->'departure'->>'starts_at','')::timestamptz,d.starts_at) as starts_at,
      coalesce(nullif(b.tour_snapshot->'departure'->>'ends_at','')::timestamptz,d.ends_at) as ends_at,
      public.tour_collects_online(o.id) as online_payment
    from public.tour_reservations b join public.tour_departures d on d.id=b.departure_id
    join public.tours t on t.id=d.tour_id join public.tour_operators o on o.id=t.operator_id
    where b.user_id=auth.uid() order by b.created_at desc limit 200
  ) q
$$;
revoke all on function public.tour_my_reservations() from public, anon;
grant execute on function public.tour_my_reservations() to authenticated;

notify pgrst, 'reload schema';
