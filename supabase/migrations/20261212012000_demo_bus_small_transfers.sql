begin;
set local lock_timeout='5s';
alter table public.bus_tickets add column transfer_total bigint check(transfer_total>0 and transfer_total<=total_price);
alter table public.bus_roundtrip_orders add column transfer_total bigint check(transfer_total>0 and transfer_total<=total_price);

-- Only the explicitly seeded Demo partner accounts qualify. Simulation-only
-- buses continue to reject all real bank payments; normal partners pay full fare.
create function private.bus_small_transfer_operator(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((select not o.is_simulated and o.status='approved'
    and u.email ~ '^bus-demo-[0-9]{2}@foodtrip[.]example[.]test$'
    and u.raw_user_meta_data ? 'foodtrip_bus_demo'
    from public.bus_operators o join auth.users u on u.id=o.applicant_id where o.id=p_id),false)
$$;
create function private.bus_set_small_transfer() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  new.transfer_total:=null;
  if new.payment_method='online' and private.bus_small_transfer_operator((new.snapshot->'operator'->>'id')::uuid) then
    new.transfer_total:=greatest(1,ceil(new.total_price::numeric/1000)::bigint);
  end if;
  return new;
end $$;
create trigger bus_set_small_transfer before insert on public.bus_tickets for each row execute function private.bus_set_small_transfer();
create function private.bus_group_small_transfer() returns trigger
language plpgsql security definer set search_path='' as $$
declare discounted int; amount bigint;
begin
  select count(transfer_total),sum(transfer_total) into discounted,amount from public.bus_tickets where id in(new.out_ticket,new.back_ticket);
  if discounted=1 then raise exception 'roundtrip-payment-unavailable' using errcode='22023'; end if;
  new.transfer_total:=case when discounted=2 then amount end;
  return new;
end $$;
create trigger bus_group_small_transfer before insert on public.bus_roundtrip_orders for each row execute function private.bus_group_small_transfer();

-- Existing unpaid, untouched Demo holds may adopt the policy. Never rewrite
-- a paid ticket or a booking with even one recorded bank transaction.
update public.bus_tickets k set transfer_total=greatest(1,ceil(k.total_price::numeric/1000)::bigint)
where k.payment_status='unpaid' and k.payment_method='online' and k.status in('held','expired')
  and private.bus_small_transfer_operator((k.snapshot->'operator'->>'id')::uuid)
  and not exists(select 1 from public.payment_transactions p where p.bus_ticket_id=k.id or p.bus_roundtrip_id=k.roundtrip_id)
  and (k.roundtrip_id is null or not exists(select 1 from public.bus_tickets b where b.roundtrip_id=k.roundtrip_id
    and (b.payment_status<>'unpaid' or b.status not in('held','expired') or not private.bus_small_transfer_operator((b.snapshot->'operator'->>'id')::uuid))));
update public.bus_roundtrip_orders g set transfer_total=(select sum(k.transfer_total) from public.bus_tickets k where k.roundtrip_id=g.id)
where (select count(*)=2 and count(transfer_total)=2 from public.bus_tickets k where k.roundtrip_id=g.id)
  and not exists(select 1 from public.payment_transactions p where p.bus_roundtrip_id=g.id);

create or replace function private.bus_ticket_json(k public.bus_tickets) returns jsonb
language sql stable security definer set search_path='' as $$
  select private.bus_ticket_json_single(k)||jsonb_build_object('roundtrip_id',k.roundtrip_id,'transfer_total',k.transfer_total)
$$;

-- Preserve existing function OIDs/ACLs and all unrelated hotel/tour logic.
-- Fail migration if an expected formula changed instead of silently skipping it.
do $patch$
declare f text;
begin
  f:=pg_get_functiondef('private.apply_sepay_transfer_live(jsonb,text,boolean)'::regprocedure);
  if position('v_received<k.total_price' in f)=0 then raise exception 'single-bus-payment-formula-missing'; end if;
  execute replace(f,'v_received<k.total_price','v_received<coalesce(k.transfer_total,k.total_price)');
  f:=pg_get_functiondef('public.apply_sepay_transfer(jsonb,text,boolean)'::regprocedure);
  if position('received<g.total_price' in f)=0 then raise exception 'group-bus-payment-formula-missing'; end if;
  execute replace(f,'received<g.total_price','received<coalesce(g.transfer_total,g.total_price)');
  f:=pg_get_functiondef('private.bus_refund_for(public.bus_tickets)'::regprocedure);
  if position('then k.total_price else 0' in f)=0 then raise exception 'bus-refund-formula-missing'; end if;
  execute replace(f,'then k.total_price else 0','then coalesce(k.transfer_total,k.total_price) else 0');
  f:=pg_get_functiondef('public.bus_set_trip(uuid,text,bigint)'::regprocedure);
  if position('then total_price else 0' in f)=0 then raise exception 'operator-cancel-formula-missing'; end if;
  f:=replace(f,'then total_price else 0','then coalesce(transfer_total,total_price) else 0');
  execute replace(f,'public.vnd(k.total_price)','public.vnd(coalesce(k.transfer_total,k.total_price))');
  f:=pg_get_functiondef('private.bus_settleable(uuid,date)'::regprocedure);
  if position('k.total_price' in f)=0 then raise exception 'bus-settlement-formula-missing'; end if;
  execute replace(f,'k.total_price','coalesce(k.transfer_total,k.total_price)');
  f:=pg_get_functiondef('private.bus_roundtrip_json(public.bus_roundtrip_orders)'::regprocedure);
  if position('private.bus_roundtrip_json_base(g)' in f)=0 then raise exception 'bus-group-json-formula-missing'; end if;
  execute replace(f,'private.bus_roundtrip_json_base(g)','(private.bus_roundtrip_json_base(g)||jsonb_build_object(''transfer_total'',g.transfer_total))');
end $patch$;
revoke all on function private.bus_small_transfer_operator(uuid),private.bus_set_small_transfer(),private.bus_group_small_transfer() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
