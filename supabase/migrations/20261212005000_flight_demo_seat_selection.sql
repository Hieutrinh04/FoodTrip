begin;
set local lock_timeout='5s';
alter table public.flight_demo_bookings add column seat_request_hash text;

create function public.flight_demo_seatmap(p_flight uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare f public.flight_demo_departures;
begin
  perform private.flight_demo_expire();
  select * into f from public.flight_demo_departures where id=p_flight;
  if f.id is null or f.departs_at<=now()+interval '30 minutes' then raise exception 'flight-unavailable' using errcode='22023'; end if;
  return private.flight_demo_json(f)||jsonb_build_object('taken',coalesce((select jsonb_agg(seat order by seat) from public.flight_demo_seats where flight_id=f.id),'[]'::jsonb));
end $$;

create function public.flight_demo_reserve_seats(p_out uuid,p_back uuid,p_names text[],p_phone text,p_key uuid,p_total bigint,p_out_seats int[],p_back_seats int[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare prior public.flight_demo_bookings; result jsonb; fingerprint text; ids uuid[]; selected uuid; wanted int[]; leg jsonb; snapshots jsonb:='[]';
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  if p_key is null then raise exception 'invalid-request' using errcode='22023'; end if;
  fingerprint:=md5(jsonb_build_array(p_out,p_back,p_names,p_phone,p_total,p_out_seats,coalesce(p_back_seats,'{}'::int[]))::text);
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_key::text,0));
  select * into prior from public.flight_demo_bookings where user_id=auth.uid() and request_key=p_key;
  if prior.id is not null then
    if prior.seat_request_hash is distinct from fingerprint then raise exception 'request-key-conflict' using errcode='22023'; end if;
    return public.flight_demo_ticket(prior.id);
  end if;
  ids:=case when p_back is null then array[p_out] else array[p_out,p_back] end;
  if coalesce(cardinality(p_names),0) not between 1 and 9 then raise exception 'invalid-name' using errcode='22023'; end if;
  if p_out is null or p_out=p_back then raise exception 'flight-unavailable' using errcode='22023'; end if;
  if p_back is null and coalesce(cardinality(p_back_seats),0)<>0 then raise exception 'invalid-seats' using errcode='22023'; end if;
  perform private.flight_demo_expire();
  perform id from public.flight_demo_departures where id=any(ids) order by id for update;
  foreach selected in array ids loop
    wanted:=case when selected=p_out then p_out_seats else p_back_seats end;
    if wanted is null or cardinality(wanted)<>cardinality(p_names)
      or exists(select 1 from unnest(wanted) s where s is null or s not between 1 and 72)
      or (select count(distinct s) from unnest(wanted) s)<>cardinality(wanted) then raise exception 'invalid-seats' using errcode='22023'; end if;
    if exists(select 1 from public.flight_demo_seats where flight_id=selected and seat=any(wanted)) then raise exception 'seat-taken' using errcode='23505'; end if;
  end loop;
  -- The existing RPC validates passengers, fares and both flight directions,
  -- creates the hold and locks both legs. All work stays in one transaction.
  result:=public.flight_demo_reserve(p_out,p_back,p_names,p_phone,p_key,p_total);
  delete from public.flight_demo_seats where booking_id=(result->>'id')::uuid;
  foreach selected in array ids loop
    wanted:=case when selected=p_out then p_out_seats else p_back_seats end;
    insert into public.flight_demo_seats(flight_id,seat,booking_id) select selected,s,(result->>'id')::uuid from unnest(wanted) s;
  end loop;
  for leg in select value from jsonb_array_elements(result->'legs') loop
    wanted:=case when (leg->>'id')::uuid=p_out then p_out_seats else p_back_seats end;
    snapshots:=snapshots||jsonb_build_array(leg||jsonb_build_object('seats',(select jsonb_agg(((s-1)/6+1)::text||substr('ABCDEF',(s-1)%6+1,1) order by n) from unnest(wanted) with ordinality as x(s,n))));
  end loop;
  update public.flight_demo_bookings set legs=snapshots,seat_request_hash=fingerprint where id=(result->>'id')::uuid;
  return public.flight_demo_ticket((result->>'id')::uuid);
end $$;
create function public.flight_demo_for_request(p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare booking uuid;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  select id into booking from public.flight_demo_bookings where user_id=auth.uid() and request_key=p_key;
  return case when booking is null then null else public.flight_demo_ticket(booking) end;
end $$;
revoke all on function public.flight_demo_seatmap(uuid) from public;
grant execute on function public.flight_demo_seatmap(uuid) to anon,authenticated;
revoke all on function public.flight_demo_reserve_seats(uuid,uuid,text[],text,uuid,bigint,int[],int[]),public.flight_demo_for_request(uuid) from public,anon;
grant execute on function public.flight_demo_reserve_seats(uuid,uuid,text[],text,uuid,bigint,int[],int[]),public.flight_demo_for_request(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
