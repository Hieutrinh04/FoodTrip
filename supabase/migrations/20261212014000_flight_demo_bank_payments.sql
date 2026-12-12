begin;
set local lock_timeout='5s';
insert into private.settings(key,value) values('demo_flight_bank','true') on conflict(key) do update set value=excluded.value;
alter table public.flight_demo_bookings
  add column payment_mode text not null default 'virtual' check(payment_mode in('virtual','bank_demo')),
  add column transfer_total bigint check(transfer_total>0 and transfer_total<=total_price),
  add column payment_code text unique,
  add column bank_received bigint not null default 0 check(bank_received>=0),
  add column refund_status text not null default 'none' check(refund_status in('none','pending','completed')),
  add column refund_bank text,add column refund_account text,add column refund_holder text,
  add column refund_reference text,add column refunded_at timestamptz;
alter table public.payment_transactions add column flight_demo_booking_id uuid references public.flight_demo_bookings(id);
create index payment_transactions_flight_demo on public.payment_transactions(flight_demo_booking_id);
do $$ declare f text; begin
  f:=pg_get_functiondef('private.new_payment_code()'::regprocedure);
  if position('exit when not exists' in f)=0 then raise exception 'payment-code-generator-missing'; end if;
  execute replace(f,'exit when not exists','exit when not exists(select 1 from public.flight_demo_bookings where payment_code=code) and not exists');
end $$;
create function private.flight_demo_bank_policy() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' and exists(select 1 from private.settings where key='demo_flight_bank' and value='true') then
    new.payment_mode:='bank_demo';new.transfer_total:=greatest(1,ceil(new.total_price::numeric/1000)::bigint);new.payment_code:=private.new_payment_code();
  end if;
  if tg_op='UPDATE' and new.payment_mode='bank_demo' and new.status='expired' and old.status='held' and new.bank_received>0 then
    new.refund_status:='pending';new.refund_amount:=new.bank_received;
  end if;
  return new;
end $$;
create trigger flight_demo_bank_policy before insert or update on public.flight_demo_bookings for each row execute function private.flight_demo_bank_policy();
update public.flight_demo_bookings set payment_mode='bank_demo',transfer_total=greatest(1,ceil(total_price::numeric/1000)::bigint),payment_code=private.new_payment_code()
where payment_status='unpaid' and status in('held','expired');
create or replace function private.flight_demo_booking_json(k public.flight_demo_bookings) returns jsonb
language sql volatile security definer set search_path='' as $$
  select to_jsonb(k)||jsonb_build_object('is_demo',true,'server_now',clock_timestamp(),
    'state_token',md5(jsonb_build_array(k.id,k.status,k.payment_status,k.total_price,k.refund_amount,k.hold_until,k.payment_mode,k.transfer_total,k.bank_received,k.refund_status)::text))
$$;
do $$ declare f text; begin
  f:=pg_get_functiondef('public.flight_demo_confirm(uuid)'::regprocedure);
  execute replace(f,'if k.status in', 'if k.payment_mode=''bank_demo'' then if k.payment_status=''paid'' then return private.flight_demo_booking_json(k); else raise exception ''bank-payment-required'' using errcode=''22023''; end if; end if; if k.status in');
  foreach f in array array['public.flight_demo_cancel(uuid)','public.flight_demo_cancel_checked(uuid,text)'] loop
    execute replace(pg_get_functiondef(f::regprocedure),'begin',E'begin\n  if exists(select 1 from public.flight_demo_bookings where id=p_ticket and user_id=auth.uid() and payment_mode=''bank_demo'') then raise exception ''bank-cancel-required'' using errcode=''22023''; end if;\n');
  end loop;
end $$;
create function public.flight_demo_cancel_bank(p_ticket uuid,p_token text,p_bank text,p_account text,p_holder text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  select * into k from public.flight_demo_bookings where id=p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if k.payment_mode<>'bank_demo' then raise exception 'not-bank-demo'; end if;
  if k.status in('cancelled','expired') then return private.flight_demo_booking_json(k); end if;
  if p_token is distinct from(private.flight_demo_booking_json(k)->>'state_token') then raise exception 'flight-booking-changed' using errcode='22023'; end if;
  if exists(select 1 from public.flight_demo_departures where id=any(k.flight_ids) and departs_at<=clock_timestamp()) then raise exception 'too-late' using errcode='22023'; end if;
  if k.bank_received>0 and (coalesce(btrim(p_bank),'')='' or coalesce(p_account,'')!~'^[0-9]{6,20}$' or length(btrim(coalesce(p_holder,'')))<2) then raise exception 'refund-account-required' using errcode='22023'; end if;
  update public.flight_demo_bookings set status='cancelled',cancelled_at=clock_timestamp(),hold_until=null,
    refund_amount=bank_received,refund_status=case when bank_received>0 then 'pending' else 'none' end,
    refund_bank=left(btrim(p_bank),100),refund_account=p_account,refund_holder=left(btrim(p_holder),150)
    where id=k.id returning * into k;
  delete from public.flight_demo_seats where booking_id=k.id;
  return private.flight_demo_booking_json(k);
end $$;
create function public.flight_demo_refund_account(p_ticket uuid,p_bank text,p_account text,p_holder text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  select * into k from public.flight_demo_bookings where id=p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if k.payment_mode<>'bank_demo' or k.refund_status<>'pending' then raise exception 'no-pending-refund'; end if;
  if coalesce(btrim(p_bank),'')='' or coalesce(p_account,'')!~'^[0-9]{6,20}$' or length(btrim(coalesce(p_holder,'')))<2 then raise exception 'refund-account-required' using errcode='22023'; end if;
  update public.flight_demo_bookings set refund_bank=left(btrim(p_bank),100),refund_account=p_account,refund_holder=left(btrim(p_holder),150) where id=k.id returning * into k;
  return private.flight_demo_booking_json(k);
end $$;
create function public.admin_flight_demo_refunds() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'guest_name',k.passengers[1],'phone',k.phone,'total_price',k.total_price,
    'refund_amount',k.refund_amount,'refund_bank',k.refund_bank,'refund_account',k.refund_account,'refund_holder',k.refund_holder,'payment_code',k.payment_code,'created_at',coalesce(k.cancelled_at,k.hold_until,k.created_at),
    'refund_token',md5(jsonb_build_array(k.id,k.refund_status,k.refund_amount,k.refund_bank,k.refund_account,k.refund_holder)::text)))
    from public.flight_demo_bookings k where payment_mode='bank_demo' and refund_status='pending'),'[]'::jsonb);
end $$;
create function public.admin_complete_flight_demo_refund(p_ticket uuid,p_reference text,p_token text) returns void
language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  select * into k from public.flight_demo_bookings where id=p_ticket for update;
  if k.id is null or k.payment_mode<>'bank_demo' then raise exception 'not-found'; end if;
  if k.refund_status='completed' then return; end if;
  if k.refund_status<>'pending' or p_token is distinct from md5(jsonb_build_array(k.id,k.refund_status,k.refund_amount,k.refund_bank,k.refund_account,k.refund_holder)::text) then raise exception 'refund-changed' using errcode='22023'; end if;
  if k.refund_account is null or char_length(btrim(coalesce(p_reference,'')))<3 then raise exception 'refund-account-required'; end if;
  update public.flight_demo_bookings set refund_status='completed',payment_status='refunded',refund_reference=left(btrim(p_reference),200),refunded_at=clock_timestamp() where id=k.id;
end $$;

alter function public.apply_sepay_transfer(jsonb,text,boolean) rename to apply_sepay_before_flight_bank;
alter function public.apply_sepay_before_flight_bank(jsonb,text,boolean) set schema private;
revoke all on function private.apply_sepay_before_flight_bank(jsonb,text,boolean) from public,anon,authenticated,service_role;
create function public.apply_sepay_transfer(p_tx jsonb,p_expected_account text,p_mock boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings; existing public.payment_transactions; code text; tx bigint; amount bigint; account text; v_outcome text;
begin
  code:=substring(upper(coalesce(p_tx->>'code','')||' '||coalesce(p_tx->>'content','')||' '||coalesce(p_tx->>'description','')) from 'FT[A-Z0-9]{10}');
  select * into k from public.flight_demo_bookings where payment_code=code and payment_mode='bank_demo';
  if k.id is null then return private.apply_sepay_before_flight_bank(p_tx,p_expected_account,p_mock); end if;
  tx:=(p_tx->>'id')::bigint;amount:=round((p_tx->>'transferAmount')::numeric)::bigint;
  if p_mock is distinct from false or tx is null or tx<=0 or amount is null or amount<0 or amount>100000000000 then raise exception 'invalid-transaction'; end if;
  perform pg_advisory_xact_lock(tx);
  select * into existing from public.payment_transactions where id=tx;
  if existing.id is not null then
    if existing.provider<>'sepay' then raise exception 'transaction-id-conflict'; end if;
    return jsonb_build_object('success',true,'duplicate',true,'outcome',existing.outcome,'transactionId',tx);
  end if;
  select * into k from public.flight_demo_bookings where id=k.id for update;
  perform private.flight_demo_expire();
  select * into k from public.flight_demo_bookings where id=k.id;
  account:=case when nullif(p_tx->>'subAccount','')=p_expected_account then p_tx->>'subAccount' else p_tx->>'accountNumber' end;
  if p_tx->>'transferType' is distinct from 'in' then v_outcome:='outgoing';
  elsif p_expected_account is null or account is distinct from p_expected_account then v_outcome:='wrong-account';
  elsif k.payment_status<>'unpaid' or k.status='cancelled' then v_outcome:='not-pending';
  else
    k.bank_received:=k.bank_received+amount;
    if k.status='expired' then
      v_outcome:='seats-gone';
      update public.flight_demo_bookings set bank_received=k.bank_received,refund_amount=k.bank_received,refund_status='pending' where id=k.id;
    elsif k.bank_received<k.transfer_total then
      v_outcome:='underpaid';update public.flight_demo_bookings set bank_received=k.bank_received where id=k.id;
    else
      v_outcome:='paid';update public.flight_demo_bookings set bank_received=k.bank_received,status='confirmed',payment_status='paid',paid_at=clock_timestamp(),hold_until=null where id=k.id;
      update public.payment_transactions set outcome='paid-partial' where flight_demo_booking_id=k.id and provider='sepay' and outcome='underpaid';
    end if;
  end if;
  insert into public.payment_transactions(id,provider,flight_demo_booking_id,payment_code,amount,content,account_number,transaction_date,raw,outcome)
    values(tx,'sepay',k.id,code,amount,left(p_tx->>'content',2000),account,coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,clock_timestamp()),p_tx,v_outcome);
  return jsonb_build_object('success',true,'outcome',v_outcome,'kind','flight-demo-bank','transactionId',tx);
end $$;
revoke all on function private.flight_demo_bank_policy() from public,anon,authenticated,service_role;
revoke all on function public.apply_sepay_transfer(jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.apply_sepay_transfer(jsonb,text,boolean) to service_role;
revoke all on function public.flight_demo_cancel_bank(uuid,text,text,text,text),public.flight_demo_refund_account(uuid,text,text,text),public.admin_flight_demo_refunds(),public.admin_complete_flight_demo_refund(uuid,text,text) from public,anon;
grant execute on function public.flight_demo_cancel_bank(uuid,text,text,text,text),public.flight_demo_refund_account(uuid,text,text,text),public.admin_flight_demo_refunds(),public.admin_complete_flight_demo_refund(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
