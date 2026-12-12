-- SePay reports a transfer into a bank's virtual account (VA) — BIDV works
-- only this way — with the main account in `accountNumber` and the VA in
-- `subAccount`. The QR shown to the traveller carries the VA, so the receiving
-- account configured as SEPAY_ACCOUNT_NUMBER is the VA. A transfer now counts
-- as ours when either field matches; everything else is unchanged from
-- 20261013100000_sepay_mock_atomic.sql.
create or replace function public.apply_sepay_transfer(p_tx jsonb,p_expected_account text,p_mock boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_id bigint; v_amount bigint; v_code text; v_account text; v_provider text;
  b public.bookings; existing public.payment_transactions; v_outcome text; v_received bigint;
begin
  if p_mock is null then raise exception 'invalid-transaction'; end if;
  v_id:=(p_tx->>'id')::bigint;
  v_amount:=round((p_tx->>'transferAmount')::numeric)::bigint;
  if v_id is null or (not p_mock and v_id<=0) or (p_mock and v_id>=0) or v_amount is null
    or v_amount<0 or v_amount>100000000000 then raise exception 'invalid-transaction'; end if;
  v_provider:=case when p_mock then 'sepay-mock' else 'sepay' end;
  v_code:=substring(upper(coalesce(p_tx->>'code','')||' '||coalesce(p_tx->>'content','')||' '||coalesce(p_tx->>'description','')) from 'FT[A-Z0-9]{10}');
  -- Record the account that matched; a VA transfer keeps its VA number.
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
    if b.id is null then v_outcome:='no-booking';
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
  end if;
  insert into public.payment_transactions(id,provider,booking_id,payment_code,amount,content,reference_code,
    account_number,gateway,transaction_date,raw,outcome)
    values(v_id,v_provider,b.id,v_code,v_amount,left(p_tx->>'content',2000),left(p_tx->>'referenceCode',200),
      v_account,left(p_tx->>'gateway',100),coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,now()),p_tx,v_outcome);
  return jsonb_build_object('success',true,'outcome',v_outcome,'transactionId',v_id,'mock',p_mock);
end $$;
revoke all on function public.apply_sepay_transfer(jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.apply_sepay_transfer(jsonb,text,boolean) to service_role;
