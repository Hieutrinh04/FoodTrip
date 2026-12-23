begin;
set local lock_timeout='5s';
create function public.admin_ecosystem_operations() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; candidates jsonb; bus_candidates jsonb; payable bigint; receivable bigint; draft_commission bigint;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  candidates:=public.admin_settlement_candidates();
  bus_candidates:=public.admin_bus_settlement_candidates();
  select coalesce(sum(greatest((x->>'net')::bigint,0)),0),coalesce(sum(greatest(-(x->>'net')::bigint,0)),0),coalesce(sum((x->>'commission')::bigint),0)
    into payable,receivable,draft_commission
    from jsonb_array_elements(coalesce(candidates->'stays','[]')||coalesce(candidates->'tours','[]')||coalesce(bus_candidates,'[]')) x;
  with tasks as (
    select 'hotel:'||b.id as id,'confirm'::text as kind,'hotel'::text as service,b.hotel_name as title,
      b.payment_code as code,b.created_at as since,coalesce(b.transfer_total,b.total_price) as amount,
      '/admin?tab=bookings'::text as href,false as needs_account
    from public.bookings b where b.fulfillment_status='awaiting' and (b.payment_status='paid' or (b.payment_status='pending' and b.payment_method='at_property'))
    union all
    select 'tour:'||r.id,'confirm','tour',coalesce(r.tour_snapshot->>'title','Tour'),r.payment_code,r.created_at,r.total_price,'/admin?tab=tour-partners',false
      from public.tour_reservations r where r.status='requested'
    union all
    select 'refund-hotel:'||b.id,'refund','hotel',b.hotel_name,b.payment_code,coalesce(b.cancelled_at,b.created_at),b.refund_amount,'/admin?tab=settlements',b.refund_account is null
      from public.bookings b where b.refund_status='pending' and coalesce(b.payment_txn_ref,'')<>'DEMO'
    union all
    select 'refund-tour:'||r.id,'refund','tour',coalesce(r.tour_snapshot->>'title','Tour'),r.payment_code,(select min(n.created_at) from public.notifications n where n.ref=r.id::text and n.kind='tour.refund_pending'),r.refund_amount,'/admin?tab=settlements',r.refund_account is null
      from public.tour_reservations r where r.refund_status='pending' and coalesce(r.payment_txn_ref,'')<>'DEMO'
    union all
    select 'refund-bus:'||coalesce(k.roundtrip_id,k.id),'refund','bus','Xe khách',
      min(coalesce(g.payment_code,k.payment_code)),min(coalesce(k.cancelled_at,k.created_at)),sum(k.refund_amount),'/admin?tab=bus',bool_or(k.refund_account is null)
      from public.bus_tickets k left join public.bus_roundtrip_orders g on g.id=k.roundtrip_id
      where k.payment_status='refund_pending' and not k.is_simulated group by coalesce(k.roundtrip_id,k.id)
    union all
    select 'refund-flight:'||k.id,'refund','flight','Máy bay Demo',k.payment_code,coalesce(k.cancelled_at,k.hold_until,k.created_at),k.refund_amount,'/admin?tab=settlements',k.refund_account is null
      from public.flight_demo_bookings k where k.refund_status='pending' and k.payment_mode='bank_demo'
    union all
    select 'transfer:'||p.id,'transfer','bank',p.outcome,p.payment_code,p.created_at,p.amount,'/admin?tab=payments',false
      from public.payment_transactions p where p.provider='sepay' and p.outcome in ('no-booking','not-pending','wrong-account','seats-gone','pay-operator','underpaid')
      and (p.outcome<>'underpaid' or
        exists(select 1 from public.bookings b where b.id=p.booking_id and b.payment_status='pending') or
        exists(select 1 from public.tour_reservations r where r.id=p.reservation_id and r.payment_status='unpaid' and r.status<>'cancelled') or
        exists(select 1 from public.bus_tickets k where k.id=p.bus_ticket_id and k.status='held') or
        exists(select 1 from public.bus_tickets k where k.roundtrip_id=p.bus_roundtrip_id and k.status='held') or
        exists(select 1 from public.flight_demo_bookings k where k.id=p.flight_demo_booking_id and k.status='held'))
  ), totals as (
    select count(*) as total,count(*) filter(where kind='confirm') as confirmations,
      count(*) filter(where kind='refund') as refunds,count(*) filter(where kind='transfer') as transfers,
      count(*) filter(where kind='refund' and since<now()-interval '48 hours') as aged_refunds from tasks
  ), money as (
    select coalesce(sum(amount) filter(where provider='sepay' and amount>0 and outcome in ('paid','underpaid','no-booking','not-pending','seats-gone','pay-operator')),0) as received,
      coalesce(sum(amount) filter(where provider='sepay' and amount>0 and outcome in ('no-booking','not-pending','seats-gone','pay-operator')),0) as exception_receipts
    from public.payment_transactions
  ), refunds as (
    select refund_amount as amount,refund_status as status from public.bookings where coalesce(payment_txn_ref,'')<>'DEMO'
    union all select refund_amount,refund_status from public.tour_reservations where coalesce(payment_txn_ref,'')<>'DEMO'
    union all select refund_amount,case payment_status when 'refund_pending' then 'pending' when 'refunded' then 'completed' end from public.bus_tickets where not is_simulated
    union all select refund_amount,refund_status from public.flight_demo_bookings where payment_mode='bank_demo'
  ), settlements as (
    select net,commission,status from public.settlements
    union all select net,commission,status from public.bus_settlements
  ) select jsonb_build_object('checked_at',now(),'totals',(select to_jsonb(t) from totals t),
    'tasks',coalesce((select jsonb_agg(to_jsonb(q) order by priority,since,id) from
      (select *,case when kind='refund' and since<now()-interval '48 hours' then 0 when kind='transfer' then 1 when kind='refund' then 2 else 3 end as priority
       from tasks order by priority,since,id limit 100) q),'[]'::jsonb),
    'finance',jsonb_build_object('received',(select received from money),'exception_receipts',(select exception_receipts from money),
      'refunded',(select coalesce(sum(amount),0) from refunds where status='completed'),
      'refund_pending',(select coalesce(sum(amount),0) from refunds where status='pending'),
      'payout_pending',(select coalesce(sum(greatest(net,0)),0) from settlements where status='pending'),
      'receivable_pending',(select coalesce(sum(greatest(-net,0)),0) from settlements where status='pending'),
      'payout_recorded',(select coalesce(sum(greatest(net,0)),0) from settlements where status='paid'),
      'commission_recorded',(select coalesce(sum(commission),0) from settlements),
      'eligible_payable',payable,'eligible_receivable',receivable,'eligible_commission',draft_commission)) into result;
  return result;
end $$;
revoke all on function public.admin_ecosystem_operations() from public,anon;
grant execute on function public.admin_ecosystem_operations() to authenticated;
notify pgrst,'reload schema';
commit;
