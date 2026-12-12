-- Native flight checkout for explicitly labelled Demo flights only.
-- No airline orders, bank payments, SePay receipts or settlements are created.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';

create table public.flight_demo_departures (
  id uuid primary key default gen_random_uuid(),
  origin text not null, destination text not null,
  departs_at timestamptz not null, arrives_at timestamptz not null,
  price bigint not null check(price>0), capacity int not null default 72 check(capacity=72),
  unique(origin,destination,departs_at), check(origin<>destination)
);
create table public.flight_demo_bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade, request_key uuid not null,
  flight_ids uuid[] not null check(cardinality(flight_ids) between 1 and 2),
  passengers text[] not null check(cardinality(passengers) between 1 and 9),
  phone text not null, legs jsonb not null,
  total_price bigint not null check(total_price>0),
  status text not null check(status in ('held','confirmed','cancelled','expired')),
  payment_status text not null default 'unpaid' check(payment_status in ('unpaid','paid','refunded')),
  hold_until timestamptz, refund_amount bigint not null default 0,
  created_at timestamptz not null default now(), paid_at timestamptz, cancelled_at timestamptz,
  unique(user_id,request_key)
);
create index flight_demo_bookings_user on public.flight_demo_bookings(user_id,created_at desc);
create index flight_demo_bookings_expiry on public.flight_demo_bookings(hold_until) where status='held';
create table public.flight_demo_seats (
  flight_id uuid not null references public.flight_demo_departures(id),
  seat int not null check(seat between 1 and 72),
  booking_id uuid not null references public.flight_demo_bookings(id) on delete cascade,
  primary key(flight_id,seat)
);
create index flight_demo_seats_booking on public.flight_demo_seats(booking_id);
alter table public.flight_demo_departures enable row level security;
alter table public.flight_demo_bookings enable row level security;
alter table public.flight_demo_seats enable row level security;
revoke all on public.flight_demo_departures,public.flight_demo_bookings,public.flight_demo_seats from anon,authenticated;

create function private.flight_demo_expire() returns void language plpgsql security definer set search_path='' as $$
begin
  with expired as (update public.flight_demo_bookings set status='expired'
    where status='held' and hold_until<=now() returning id)
  delete from public.flight_demo_seats where booking_id in (select id from expired);
end $$;
revoke all on function private.flight_demo_expire() from public,anon,authenticated;

create function private.flight_demo_json(f public.flight_demo_departures) returns jsonb
language sql stable security definer set search_path='' as $$
  select to_jsonb(f)||jsonb_build_object('is_demo',true,'airline','FoodTrip Air Demo',
    'number','FTD-'||to_char(f.departs_at at time zone 'Asia/Ho_Chi_Minh','HH24MI'),
    'seats_left',f.capacity-(select count(*) from public.flight_demo_seats s where s.flight_id=f.id))
$$;
revoke all on function private.flight_demo_json(public.flight_demo_departures) from public,anon,authenticated;

create function public.flight_demo_search(p_from text,p_to text,p_date date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare airports text[]:=array['HAN','SGN','DAD','CXR','DLI','HUI','PQC','VCA','HPH','VDO','VII','THD','VDH','VCL','UIH','TBB','PXU','BMV','VKG','CAH','VCS','DIN'];
  departure timestamptz; hour time;
begin
  if p_from is null or p_to is null or not(p_from=any(airports)) or not(p_to=any(airports)) or p_from=p_to then raise exception 'invalid-airports' using errcode='22023'; end if;
  if p_date is null or p_date<(now() at time zone 'Asia/Ho_Chi_Minh')::date or p_date>(now() at time zone 'Asia/Ho_Chi_Minh')::date+180 then raise exception 'invalid-flight-date' using errcode='22023'; end if;
  perform private.flight_demo_expire();
  foreach hour in array array['07:30'::time,'13:00'::time,'19:30'::time] loop
    departure:=(p_date+hour) at time zone 'Asia/Ho_Chi_Minh';
    if departure<=now()+interval '30 minutes' then continue; end if;
    insert into public.flight_demo_departures(origin,destination,departs_at,arrives_at,price)
      values(p_from,p_to,departure,departure+interval '100 minutes',950000+abs(hashtext(p_from||p_to||hour)::bigint)%11*50000)
      on conflict(origin,destination,departs_at) do nothing;
  end loop;
  return coalesce((select jsonb_agg(private.flight_demo_json(f) order by f.departs_at)
    from public.flight_demo_departures f where f.origin=p_from and f.destination=p_to
      and (f.departs_at at time zone 'Asia/Ho_Chi_Minh')::date=p_date and f.departs_at>now()+interval '30 minutes'),'[]'::jsonb);
end $$;
revoke all on function public.flight_demo_search(text,text,date) from public;
grant execute on function public.flight_demo_search(text,text,date) to anon,authenticated;

create function public.flight_demo_reserve(p_out uuid,p_back uuid,p_names text[],p_phone text,p_key uuid,p_total bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare prior public.flight_demo_bookings; k public.flight_demo_bookings; f public.flight_demo_departures;
  outbound public.flight_demo_departures; inbound public.flight_demo_departures;
  ids uuid[]; seats int[]; total bigint:=0; v_legs jsonb:='[]'::jsonb; selected uuid;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  if p_key is null then raise exception 'invalid-request' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_key::text,0));
  ids:=case when p_back is null then array[p_out] else array[p_out,p_back] end;
  select * into prior from public.flight_demo_bookings where user_id=auth.uid() and request_key=p_key;
  if prior.id is not null then
    if prior.flight_ids is distinct from ids or prior.passengers is distinct from p_names or prior.phone is distinct from p_phone then raise exception 'request-key-conflict' using errcode='22023'; end if;
    perform private.flight_demo_expire();
    return (select to_jsonb(b)||jsonb_build_object('is_demo',true) from public.flight_demo_bookings b where id=prior.id);
  end if;
  if coalesce(cardinality(p_names),0) not between 1 and 9 or exists(select 1 from unnest(p_names) n where n is null or char_length(btrim(n)) not between 2 and 100) then raise exception 'invalid-name' using errcode='22023'; end if;
  if char_length(regexp_replace(coalesce(p_phone,''),'\D','','g')) not between 9 and 15 then raise exception 'invalid-phone' using errcode='22023'; end if;
  if p_out is null or p_out=p_back then raise exception 'flight-unavailable' using errcode='22023'; end if;
  perform private.flight_demo_expire();
  -- Lock both legs in stable order; a round trip is reserved in one transaction.
  perform id from public.flight_demo_departures where id=any(ids) order by id for update;
  select * into outbound from public.flight_demo_departures where id=p_out;
  select * into inbound from public.flight_demo_departures where id=p_back;
  if outbound.id is null or (p_back is not null and (inbound.id is null or inbound.origin<>outbound.destination or inbound.destination<>outbound.origin or inbound.departs_at<=outbound.arrives_at)) then raise exception 'flight-unavailable' using errcode='22023'; end if;
  foreach selected in array ids loop
    select * into f from public.flight_demo_departures where id=selected;
    if f.departs_at<=now()+interval '30 minutes' then raise exception 'flight-unavailable' using errcode='22023'; end if;
    total:=total+f.price*cardinality(p_names);
  end loop;
  if total is distinct from p_total then raise exception 'price-changed' using errcode='22023'; end if;
  insert into public.flight_demo_bookings(user_id,request_key,flight_ids,passengers,phone,legs,total_price,status,hold_until)
    values(auth.uid(),p_key,ids,p_names,p_phone,'[]',total,'held',now()+interval '15 minutes') returning * into k;
  foreach selected in array ids loop
    select array_agg(seat order by seat) into seats from (select n as seat from generate_series(1,72) n
      where not exists(select 1 from public.flight_demo_seats s where s.flight_id=selected and s.seat=n) order by n limit cardinality(p_names)) free;
    if coalesce(cardinality(seats),0)<>cardinality(p_names) then raise exception 'seat-taken' using errcode='23505'; end if;
    insert into public.flight_demo_seats(flight_id,seat,booking_id) select selected,n,k.id from unnest(seats) n;
    select * into f from public.flight_demo_departures where id=selected;
    v_legs:=v_legs||jsonb_build_array(private.flight_demo_json(f)||jsonb_build_object('seats',
      (select jsonb_agg(((n-1)/6+1)::text||substr('ABCDEF',(n-1)%6+1,1) order by n) from unnest(seats) n)));
  end loop;
  update public.flight_demo_bookings set legs=v_legs where id=k.id;
  return to_jsonb(k)||jsonb_build_object('legs',v_legs,'is_demo',true);
end $$;
revoke all on function public.flight_demo_reserve(uuid,uuid,text[],text,uuid,bigint) from public,anon;
grant execute on function public.flight_demo_reserve(uuid,uuid,text[],text,uuid,bigint) to authenticated;

create function public.flight_demo_ticket(p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  perform private.flight_demo_expire();
  select * into k from public.flight_demo_bookings where id=p_ticket;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  return to_jsonb(k)||jsonb_build_object('is_demo',true);
end $$;
create function public.flight_demo_my_tickets() returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  perform private.flight_demo_expire();
  return coalesce((select jsonb_agg(to_jsonb(k)||jsonb_build_object('is_demo',true) order by k.created_at desc) from public.flight_demo_bookings k where user_id=auth.uid()),'[]'::jsonb);
end $$;
create function public.flight_demo_confirm(p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  perform private.flight_demo_expire();
  select * into k from public.flight_demo_bookings where id=p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if k.status='confirmed' and k.payment_status='paid' then return to_jsonb(k)||jsonb_build_object('is_demo',true); end if;
  if k.status='expired' then return to_jsonb(k)||jsonb_build_object('is_demo',true); end if;
  if k.status<>'held' then raise exception 'ticket-not-active' using errcode='22023'; end if;
  update public.flight_demo_bookings set status='confirmed',payment_status='paid',paid_at=now(),hold_until=null where id=k.id returning * into k;
  return to_jsonb(k)||jsonb_build_object('is_demo',true);
end $$;
create function public.flight_demo_cancel(p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  perform private.flight_demo_expire();
  select * into k from public.flight_demo_bookings where id=p_ticket for update;
  if k.id is null or k.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if k.status='cancelled' then return to_jsonb(k)||jsonb_build_object('is_demo',true); end if;
  if k.status not in ('held','confirmed') or exists(select 1 from jsonb_array_elements(k.legs) f where (f->>'departs_at')::timestamptz<=now()) then raise exception 'too-late' using errcode='22023'; end if;
  update public.flight_demo_bookings set status='cancelled',cancelled_at=now(),hold_until=null,
    refund_amount=case when payment_status='paid' then total_price else 0 end,
    payment_status=case when payment_status='paid' then 'refunded' else payment_status end where id=k.id returning * into k;
  delete from public.flight_demo_seats where booking_id=k.id;
  return to_jsonb(k)||jsonb_build_object('is_demo',true);
end $$;
revoke all on function public.flight_demo_ticket(uuid),public.flight_demo_my_tickets(),public.flight_demo_confirm(uuid),public.flight_demo_cancel(uuid) from public,anon;
grant execute on function public.flight_demo_ticket(uuid),public.flight_demo_my_tickets(),public.flight_demo_confirm(uuid),public.flight_demo_cancel(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
