-- Confirm exactly the cancellation/refund the customer or admin reviewed.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
alter function private.bus_roundtrip_quote(public.bus_roundtrip_orders) rename to bus_roundtrip_quote_base;
create function private.bus_roundtrip_quote(g public.bus_roundtrip_orders) returns jsonb
language sql stable security definer set search_path='' as $$
  select q||jsonb_build_object('quote_token',md5((q||jsonb_build_object('states',(
    select jsonb_agg(jsonb_build_array(k.id,k.status,k.payment_status) order by k.id)
    from public.bus_tickets k where k.roundtrip_id=g.id)))::text))
  from (select private.bus_roundtrip_quote_base(g) q) x
$$;
revoke all on function private.bus_roundtrip_quote(public.bus_roundtrip_orders),private.bus_roundtrip_quote_base(public.bus_roundtrip_orders) from public,anon,authenticated,service_role;

create function public.bus_roundtrip_for_request(p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  perform public.bus_expire_holds();
  select * into g from public.bus_roundtrip_orders where user_id=auth.uid() and request_key=p_key;
  return case when g.id is not null then private.bus_roundtrip_json(g) else null end;
end $$;

create function public.bus_cancel_roundtrip_checked(p_order uuid,p_reason text,p_bank text,p_account text,p_holder text,p_quote_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders; q jsonb;
begin
  select * into g from public.bus_roundtrip_orders where id=p_order for update;
  if g.id is null or g.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  perform id from public.bus_tickets where roundtrip_id=g.id order by id for update;
  if not exists(select 1 from public.bus_tickets where roundtrip_id=g.id and status not in ('cancelled','expired')) then return private.bus_roundtrip_json(g); end if;
  q:=private.bus_roundtrip_quote(g);
  if p_quote_token is distinct from q->>'quote_token' then raise exception 'quote-changed' using errcode='22023'; end if;
  return public.bus_cancel_roundtrip(p_order,p_reason,p_bank,p_account,p_holder);
end $$;
revoke all on function public.bus_cancel_roundtrip(uuid,text,text,text,text) from public,anon,authenticated,service_role;

create function private.bus_roundtrip_refund_token(p_order uuid) returns text
language sql stable security definer set search_path='' as $$
  select md5(coalesce(jsonb_agg(jsonb_build_array(id,refund_amount,refund_bank,refund_account,refund_holder) order by id)::text,'[]'))
  from public.bus_tickets where roundtrip_id=p_order and payment_status='refund_pending'
$$;
revoke all on function private.bus_roundtrip_refund_token(uuid) from public,anon,authenticated,service_role;
alter function public.admin_bus_roundtrip_refunds() rename to admin_bus_roundtrip_refunds_base;
alter function public.admin_bus_roundtrip_refunds_base() set schema private;
revoke all on function private.admin_bus_roundtrip_refunds_base() from public,anon,authenticated,service_role;
create function public.admin_bus_roundtrip_refunds() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(x||jsonb_build_object('refund_token',private.bus_roundtrip_refund_token((x->>'id')::uuid)))
    from jsonb_array_elements(private.admin_bus_roundtrip_refunds_base()) x),'[]'::jsonb);
end $$;
create function public.admin_complete_bus_roundtrip_refund_checked(p_order uuid,p_reference text,p_refund_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  perform 1 from public.bus_roundtrip_orders where id=p_order for update;
  if not found then raise exception 'not-found'; end if;
  perform id from public.bus_tickets where roundtrip_id=p_order order by id for update;
  if not exists(select 1 from public.bus_tickets where roundtrip_id=p_order and payment_status='refund_pending') then return; end if;
  if p_refund_token is distinct from private.bus_roundtrip_refund_token(p_order) then raise exception 'refund-changed' using errcode='22023'; end if;
  perform public.admin_complete_bus_roundtrip_refund(p_order,p_reference);
end $$;
revoke all on function public.admin_complete_bus_roundtrip_refund(uuid,text) from public,anon,authenticated,service_role;

-- The operator sees the same order code as the passenger, never a child payment code.
create or replace function public.bus_trip_manifest(p_trip uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_operator uuid;
begin
  select r.operator_id into v_operator from public.bus_trips t join public.bus_routes r on r.id=t.route_id where t.id=p_trip;
  perform private.bus_require(v_operator);
  perform public.bus_expire_holds();
  return coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'seats',to_jsonb(k.seats),'passenger_name',k.passenger_name,'phone',k.phone,
    'total_price',k.total_price,'payment_method',k.payment_method,'status',k.status,'payment_status',k.payment_status,
    'payment_code',coalesce(g.payment_code,k.payment_code),'roundtrip_id',k.roundtrip_id,'hold_until',k.hold_until) order by k.seats[1])
    from public.bus_tickets k left join public.bus_roundtrip_orders g on g.id=k.roundtrip_id
    where k.trip_id=p_trip and k.status in ('held','confirmed','boarded','no_show')),'[]'::jsonb);
end $$;

revoke all on function public.bus_roundtrip_for_request(uuid),public.bus_cancel_roundtrip_checked(uuid,text,text,text,text,text),public.admin_bus_roundtrip_refunds(),public.admin_complete_bus_roundtrip_refund_checked(uuid,text,text) from public,anon;
grant execute on function public.bus_roundtrip_for_request(uuid),public.bus_cancel_roundtrip_checked(uuid,text,text,text,text,text),public.admin_bus_roundtrip_refunds(),public.admin_complete_bus_roundtrip_refund_checked(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
