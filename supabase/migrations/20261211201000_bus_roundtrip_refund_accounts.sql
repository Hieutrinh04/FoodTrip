-- Every pending leg of a combined refund uses one receiving account.
begin;
set local lock_timeout='5s';
alter function private.bus_roundtrip_json(public.bus_roundtrip_orders) rename to bus_roundtrip_json_base;
create function private.bus_roundtrip_json(g public.bus_roundtrip_orders) returns jsonb
language sql stable security definer set search_path='' as $$
  select private.bus_roundtrip_json_base(g)||jsonb_build_object('refund_account_set',
    case when count(*)=0 then true else bool_and(refund_account is not null)
      and count(distinct(refund_bank,refund_account,refund_holder))=1 end)
  from public.bus_tickets where roundtrip_id=g.id and payment_status='refund_pending'
$$;
revoke all on function private.bus_roundtrip_json(public.bus_roundtrip_orders),private.bus_roundtrip_json_base(public.bus_roundtrip_orders) from public,anon,authenticated,service_role;

create or replace function public.bus_cancel_roundtrip_checked(p_order uuid,p_reason text,p_bank text,p_account text,p_holder text,p_quote_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders; q jsonb; result jsonb;
begin
  select * into g from public.bus_roundtrip_orders where id=p_order for update;
  if g.id is null or g.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  perform id from public.bus_tickets where roundtrip_id=g.id order by id for update;
  if not exists(select 1 from public.bus_tickets where roundtrip_id=g.id and status not in ('cancelled','expired')) then return private.bus_roundtrip_json(g); end if;
  q:=private.bus_roundtrip_quote(g);
  if p_quote_token is distinct from q->>'quote_token' then raise exception 'quote-changed' using errcode='22023'; end if;
  result:=public.bus_cancel_roundtrip(p_order,p_reason,p_bank,p_account,p_holder);
  if p_account is not null and exists(select 1 from public.bus_tickets where roundtrip_id=g.id and payment_status='refund_pending') then
    return public.bus_roundtrip_refund_account(p_order,p_bank,p_account,p_holder);
  end if;
  return result;
end $$;
notify pgrst,'reload schema';
commit;
