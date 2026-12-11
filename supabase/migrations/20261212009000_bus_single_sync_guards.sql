begin;
set local lock_timeout='5s';
-- Compare the quote while holding the ticket lock, including time boundaries.
create or replace function private.bus_refund_for(k public.bus_tickets) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare dep timestamptz:=(k.snapshot->>'departs_at')::timestamptz;
  free_until timestamptz:=dep-make_interval(hours=>coalesce((k.snapshot->'route'->>'free_cancel_hours')::int,0)); q jsonb;
begin
  if k.status not in ('held','confirmed') or dep<=clock_timestamp() then
    q:=jsonb_build_object('cancellable',false,'reason','too-late','refund',0);
  elsif k.payment_status<>'paid' then
    q:=jsonb_build_object('cancellable',true,'refund',0,'unpaid',true);
  else
    q:=jsonb_build_object('cancellable',true,'refund',case when clock_timestamp()<=free_until then k.total_price else 0 end,'free_until',free_until);
  end if;
  return q||jsonb_build_object('quote_token',md5(jsonb_build_array(k.id,k.status,k.payment_status,k.total_price,q)::text));
end $$;
create function public.bus_cancel_ticket_checked(p_ticket uuid,p_reason text,p_bank text,p_account text,p_holder text,p_quote_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k public.bus_tickets; q jsonb; result jsonb;
begin
  select * into k from public.bus_tickets where id=p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if k.roundtrip_id is not null then raise exception 'roundtrip-required' using errcode='22023'; end if;
  if k.status in ('cancelled','expired') then return private.bus_ticket_json(k); end if;
  q:=private.bus_refund_for(k);
  if p_quote_token is distinct from q->>'quote_token' then raise exception 'quote-changed' using errcode='22023'; end if;
  result:=public.bus_cancel_ticket(p_ticket,p_reason,p_bank,p_account,p_holder);
  if (select refund_amount from public.bus_tickets where id=p_ticket) is distinct from (q->>'refund')::bigint then raise exception 'quote-changed' using errcode='22023'; end if;
  return result;
end $$;
create function private.bus_single_refund_token(k public.bus_tickets) returns text
language sql immutable set search_path='' as $$
  select md5(jsonb_build_array(k.id,k.payment_status,k.refund_amount,k.refund_bank,k.refund_account,k.refund_holder)::text)
$$;
create or replace function public.admin_bus_refunds() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(x||jsonb_build_object('refund_token',private.bus_single_refund_token(k)))
    from jsonb_array_elements(private.admin_bus_refunds_single()) x join public.bus_tickets k on k.id=(x->>'id')::uuid
    where k.roundtrip_id is null),'[]'::jsonb);
end $$;
create function public.admin_complete_bus_refund_checked(p_ticket uuid,p_reference text,p_refund_token text) returns void
language plpgsql security definer set search_path='' as $$
declare k public.bus_tickets;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_reference,'')))<3 then raise exception 'invalid-reference' using errcode='22023'; end if;
  select * into k from public.bus_tickets where id=p_ticket for update;
  if k.id is null then raise exception 'not-found'; end if;
  if k.roundtrip_id is not null then raise exception 'roundtrip-required' using errcode='22023'; end if;
  if k.payment_status='refunded' then return; end if;
  if k.payment_status<>'refund_pending' or p_refund_token is distinct from private.bus_single_refund_token(k) then raise exception 'refund-changed' using errcode='22023'; end if;
  perform public.admin_complete_bus_refund(p_ticket,p_reference);
end $$;
revoke all on function private.bus_single_refund_token(public.bus_tickets) from public,anon,authenticated,service_role;
revoke all on function public.bus_cancel_ticket_checked(uuid,text,text,text,text,text),public.admin_complete_bus_refund_checked(uuid,text,text) from public,anon;
grant execute on function public.bus_cancel_ticket_checked(uuid,text,text,text,text,text),public.admin_complete_bus_refund_checked(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
