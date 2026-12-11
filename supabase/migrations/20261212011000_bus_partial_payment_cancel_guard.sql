begin;
set local lock_timeout='5s';
-- Do not cancel a partially paid hold as an unpaid, zero-refund booking.
create or replace function private.bus_refund_for(k public.bus_tickets) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare dep timestamptz:=(k.snapshot->>'departs_at')::timestamptz;
  free_until timestamptz:=dep-make_interval(hours=>coalesce((k.snapshot->'route'->>'free_cancel_hours')::int,0)); q jsonb; received bigint:=0;
begin
  if k.payment_status='unpaid' and k.payment_method='online' and not k.is_simulated then
    select coalesce(sum(amount),0) into received from public.payment_transactions
      where provider='sepay' and outcome='underpaid' and (bus_ticket_id=k.id or (k.roundtrip_id is not null and bus_roundtrip_id=k.roundtrip_id));
  end if;
  if received>0 then
    q:=jsonb_build_object('cancellable',false,'reason','payment-in-progress','refund',0,'received',received);
  elsif k.status not in ('held','confirmed') or dep<=clock_timestamp() then
    q:=jsonb_build_object('cancellable',false,'reason','too-late','refund',0);
  elsif k.payment_status<>'paid' then
    q:=jsonb_build_object('cancellable',true,'refund',0,'unpaid',true);
  else
    q:=jsonb_build_object('cancellable',true,'refund',case when clock_timestamp()<=free_until then k.total_price else 0 end,'free_until',free_until);
  end if;
  return q||jsonb_build_object('quote_token',md5(jsonb_build_array(k.id,k.status,k.payment_status,k.total_price,q)::text));
end $$;
create or replace function private.bus_roundtrip_quote(g public.bus_roundtrip_orders) returns jsonb
language sql stable security definer set search_path='' as $$
  select q||case when not (q->>'cancellable')::boolean and exists(select 1 from public.payment_transactions where bus_roundtrip_id=g.id and provider='sepay' and outcome='underpaid') then jsonb_build_object('reason','payment-in-progress') else '{}'::jsonb end||jsonb_build_object('quote_token',md5((q||jsonb_build_object('states',(
    select jsonb_agg(jsonb_build_array(k.id,k.status,k.payment_status) order by k.id)
    from public.bus_tickets k where k.roundtrip_id=g.id)))::text))
  from (select private.bus_roundtrip_quote_base(g) q) x
$$;
notify pgrst,'reload schema';
commit;
