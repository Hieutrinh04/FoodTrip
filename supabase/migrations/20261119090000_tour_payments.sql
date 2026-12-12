-- Paying for a tour through FoodTrip.
--
-- A traveller pays once the operator has confirmed the seats, so a declined
-- request never needs a refund. The transfer goes through the same SePay QR
-- and webhook as room bookings: every reservation gets its own "FT…" payment
-- code, unique across bookings and reservations, and apply_sepay_transfer
-- settles whichever of the two the code belongs to.
--
-- Refunds: an operator cancelling a paid reservation owes the full price; a
-- traveller may cancel a paid reservation online up to 48 hours before the
-- start for a full refund, later only by contacting the operator. An
-- administrator sends the money and records the reference, as for rooms.
-- Payouts to operators now count only reservations paid through FoodTrip,
-- because that is the only money FoodTrip holds.

-- One generator for both tables so a code never names two things.
create or replace function private.new_payment_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v_code text;
begin
  loop
    v_code := 'FT' || upper(substr(md5(gen_random_uuid()::text), 1, 10));
    exit when not exists (select 1 from public.bookings where payment_code = v_code)
          and not exists (select 1 from public.tour_reservations where payment_code = v_code);
  end loop;
  return v_code;
end $$;
revoke all on function private.new_payment_code() from public, anon, authenticated;

alter table public.tour_reservations
  add column if not exists payment_code text,
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid', 'refunded')),
  add column if not exists payment_txn_ref text,
  add column if not exists paid_at timestamptz,
  add column if not exists refund_status text check (refund_status in ('pending', 'completed')),
  add column if not exists refund_amount bigint,
  add column if not exists refund_bank text,
  add column if not exists refund_account text,
  add column if not exists refund_holder text,
  add column if not exists refund_reference text,
  add column if not exists refunded_at timestamptz;

update public.tour_reservations set payment_code = private.new_payment_code() where payment_code is null;
alter table public.tour_reservations alter column payment_code set default private.new_payment_code(),
  alter column payment_code set not null;
create unique index if not exists tour_reservations_payment_code_key on public.tour_reservations (payment_code);

alter table public.payment_transactions
  add column if not exists reservation_id uuid references public.tour_reservations (id) on delete set null;
create index if not exists payment_transactions_reservation_idx on public.payment_transactions (reservation_id);

-- Settling a transfer: rooms first (unchanged from 20261118100000), then tours.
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
      if b.payment_status<>'pending' then v_outcome:='not-pending';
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
      -- A tour is payable only once confirmed, and only once.
      if r.status<>'confirmed' or r.payment_status<>'unpaid' then v_outcome:='not-pending';
      -- The operator has not moved to FoodTrip collecting (20261119100000).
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

-- Cancelling: a paid reservation becomes a refund owed. The traveller gives
-- the account to refund to when cancelling a paid reservation themselves.
drop function if exists public.tour_set_reservation(uuid,text,text);
create function public.tour_set_reservation(p_booking uuid,p_status text,p_note text default '',
  p_bank text default null,p_account text default null,p_holder text default null) returns void
language plpgsql security definer set search_path='' as $$
declare b public.tour_reservations; d public.tour_departures; operator uuid; manager boolean; guest boolean;
begin
  select * into b from public.tour_reservations where id=p_booking;
  if b.id is null then raise exception 'booking-not-found'; end if;
  select * into d from public.tour_departures where id=b.departure_id for update;
  select * into b from public.tour_reservations where id=p_booking for update;
  select operator_id into operator from public.tours where id=d.tour_id;
  manager:=public.tour_can_manage(operator);
  guest:=b.user_id is not distinct from auth.uid();
  if not manager and not guest then raise exception 'not-your-booking'; end if;
  if not coalesce((p_status='cancelled' and b.status in ('requested','confirmed') and d.starts_at>now())
    or (manager and b.status='requested' and p_status='confirmed' and d.starts_at>now())
    or (manager and b.status='confirmed' and p_status='completed' and d.ends_at<=now()),false) then raise exception 'transition-not-allowed'; end if;
  if manager and not guest and p_status='cancelled' and length(btrim(coalesce(p_note,'')))<3 then raise exception 'note-required'; end if;
  if p_status='cancelled' and b.payment_status='paid' then
    if not manager or guest then
      if d.starts_at < now() + interval '48 hours' then raise exception 'paid-cancel-too-late' using errcode='22023'; end if;
      if char_length(btrim(coalesce(p_bank,'')))<2 or coalesce(p_account,'') !~ '^[0-9]{6,20}$' or char_length(btrim(coalesce(p_holder,'')))<2 then
        raise exception 'refund-account-required' using errcode='22023';
      end if;
    end if;
    update public.tour_reservations set refund_status='pending', refund_amount=b.total_price,
      refund_bank=nullif(btrim(coalesce(p_bank,'')),''), refund_account=nullif(p_account,''),
      refund_holder=nullif(upper(btrim(coalesce(p_holder,''))),'') where id=b.id;
  end if;
  update public.tour_reservations set status=p_status,note=left(coalesce(p_note,''),2000) where id=b.id;
  perform public.admin_log('tour.reservation_'||p_status,'tour_reservations',b.id::text,
    jsonb_build_object('refund',case when b.payment_status='paid' and p_status='cancelled' then b.total_price end));
end $$;
revoke all on function public.tour_set_reservation(uuid,text,text,text,text,text) from public, anon;
grant execute on function public.tour_set_reservation(uuid,text,text,text,text,text) to authenticated;

-- Where to send a tour refund the operator's cancellation created.
create or replace function public.tour_set_refund_account(p_reservation uuid,p_bank text,p_account text,p_holder text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if char_length(btrim(coalesce(p_bank,'')))<2 or coalesce(p_account,'') !~ '^[0-9]{6,20}$' or char_length(btrim(coalesce(p_holder,'')))<2 then
    raise exception 'refund-account-required' using errcode='22023';
  end if;
  update public.tour_reservations set refund_bank=btrim(p_bank), refund_account=p_account, refund_holder=upper(btrim(p_holder))
  where id=p_reservation and user_id=auth.uid() and refund_status='pending';
  if not found then raise exception 'no-pending-refund' using errcode='22023'; end if;
end $$;
revoke all on function public.tour_set_refund_account(uuid,text,text,text) from public, anon;
grant execute on function public.tour_set_refund_account(uuid,text,text,text) to authenticated;

create or replace function public.admin_complete_tour_refund(p_reservation uuid,p_reference text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_reference,'')))<3 then raise exception 'reference-required' using errcode='22023'; end if;
  update public.tour_reservations set refund_status='completed', refund_reference=btrim(p_reference), refunded_at=now(),
    payment_status='refunded'
  where id=p_reservation and refund_status='pending';
  if not found then raise exception 'no-pending-refund' using errcode='22023'; end if;
  perform public.admin_log('tour.refunded','tour_reservations',p_reservation::text,jsonb_build_object('reference',btrim(p_reference)));
end $$;
revoke all on function public.admin_complete_tour_refund(uuid,text) from public, anon;
grant execute on function public.admin_complete_tour_refund(uuid,text) to authenticated;

-- Payouts: only reservations whose money FoodTrip received.
create or replace function public.tour_settleable(p_operator uuid, p_until date) returns setof public.tour_reservations
language sql stable security definer set search_path = '' as $$
  select r.* from public.tour_reservations r
    join public.tour_departures d on d.id = r.departure_id join public.tours t on t.id = d.tour_id
  where t.operator_id = p_operator and r.status = 'completed' and r.payment_status = 'paid'
    and coalesce(r.payment_txn_ref, '') <> 'DEMO' and r.settlement_id is null
    and (d.ends_at at time zone 'Asia/Ho_Chi_Minh')::date <= p_until
$$;
revoke all on function public.tour_settleable(uuid, date) from public, anon, authenticated;

-- Tell both sides when a tour is paid, and the traveller when a refund is owed.
create or replace function public.tour_payment_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text; v_operator uuid;
begin
  select t.title, t.operator_id into v_title, v_operator
  from public.tour_departures d join public.tours t on t.id = d.tour_id where d.id = new.departure_id;
  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    perform public.notify(new.user_id, 'tour.paid', 'Đã nhận thanh toán tour',
      v_title || ' · ' || new.seats || ' người · ' || new.total_price || 'đ.', '/bookings#tours', new.id::text);
    perform public.notify_operator(v_operator, 'tour.paid', 'Khách đã thanh toán tour',
      new.guest_name || ' · ' || v_title || ' · ' || new.total_price || 'đ.', '/partner/tours?tab=reservations', new.id::text);
  end if;
  if new.refund_status = 'pending' and old.refund_status is distinct from 'pending' then
    perform public.notify(new.user_id, 'tour.refund_pending', 'Bạn sẽ được hoàn tiền tour',
      v_title || ' · ' || new.refund_amount || 'đ' ||
      case when new.refund_account is null then '. Hãy nhập tài khoản nhận hoàn tiền.' else '.' end, '/bookings#tours', new.id::text);
  end if;
  if new.refund_status = 'completed' and old.refund_status is distinct from 'completed' then
    perform public.notify(new.user_id, 'tour.refunded', 'Đã hoàn tiền tour',
      v_title || ' · ' || new.refund_amount || 'đ · mã ' || coalesce(new.refund_reference, '') || '.', '/bookings#tours', new.id::text);
  end if;
  return null;
end $$;
revoke all on function public.tour_payment_notify() from public, anon, authenticated;
drop trigger if exists tour_payment_notify on public.tour_reservations;
create trigger tour_payment_notify after update on public.tour_reservations for each row execute function public.tour_payment_notify();

-- The confirmation now points the traveller at paying on FoodTrip.
create or replace function public.tour_reservations_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text; v_start timestamptz; v_operator uuid; v_when text;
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
      perform public.notify(new.user_id, 'tour.confirmed', 'Đơn vị tour đã xác nhận chỗ',
        v_title || ' · ' || v_when || ' · ' || new.seats || ' người. Thanh toán bằng chuyển khoản QR trong mục Đặt chỗ của tôi.', '/bookings#tours', new.id::text);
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

notify pgrst, 'reload schema';
