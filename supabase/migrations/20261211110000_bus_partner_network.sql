-- Multi-operator partnership applications and public brand pages. Private
-- application contacts/documents are never returned by the public catalogue.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';

create table public.bus_partner_profiles (
  operator_id uuid primary key references public.bus_operators(id) on delete cascade,
  legal_name text not null check(char_length(btrim(legal_name)) between 2 and 200),
  tax_code text not null default '' check(char_length(tax_code)<=30),
  contact_name text not null check(char_length(btrim(contact_name)) between 2 and 150),
  contact_email text not null check(char_length(contact_email)<=254 and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  fleet_size integer not null check(fleet_size between 1 and 10000),
  service_area text not null check(char_length(btrim(service_area)) between 2 and 1000),
  accepted_version text not null,
  accepted_at timestamptz not null,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.bus_application_events (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references public.bus_operators(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check(action in ('submitted','updated','resubmitted','approved','rejected','suspended')),
  note text not null default '' check(char_length(note)<=2000),
  created_at timestamptz not null default now()
);
create index bus_application_events_operator_idx on public.bus_application_events(operator_id,created_at);
alter table public.bus_partner_profiles enable row level security;
alter table public.bus_application_events enable row level security;
revoke all on public.bus_partner_profiles,public.bus_application_events from public,anon,authenticated;

create function public.bus_submit_application(p_operator uuid,p jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare o public.bus_operators; v_id uuid; v_action text; v_fleet integer;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' or p->'accepted' is distinct from 'true'::jsonb then
    raise exception 'application-consent-required' using errcode='22023'; end if;
  if char_length(btrim(coalesce(p->>'name',''))) not between 2 and 200
    or char_length(btrim(coalesce(p->>'legal_name',''))) not between 2 and 200
    or char_length(btrim(coalesce(p->>'contact_name',''))) not between 2 and 150
    or char_length(btrim(coalesce(p->>'address',''))) not between 5 and 500
    or char_length(btrim(coalesce(p->>'service_area',''))) not between 2 and 1000
    or char_length(coalesce(p->>'tax_code',''))>30
    or char_length(coalesce(p->>'license',''))>100
    or char_length(coalesce(p->>'description',''))>2000 then
    raise exception 'invalid-application' using errcode='22023'; end if;
  if char_length(coalesce(p->>'phone',''))>30 or char_length(regexp_replace(coalesce(p->>'phone',''),'\D','','g')) not between 9 and 15 then
    raise exception 'invalid-phone' using errcode='22023'; end if;
  if char_length(btrim(coalesce(p->>'contact_email','')))>254
    or btrim(coalesce(p->>'contact_email','')) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'invalid-contact-email' using errcode='22023'; end if;
  if coalesce(p->>'fleet_size','') !~ '^[0-9]{1,5}$' then raise exception 'invalid-fleet-size' using errcode='22023'; end if;
  v_fleet:=(p->>'fleet_size')::integer;
  if v_fleet not between 1 and 10000 then raise exception 'invalid-fleet-size' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtext('bus-application:'||auth.uid()::text));
  if p_operator is null then
    select * into o from public.bus_operators where applicant_id=auth.uid() and status='pending' for update;
  else
    select * into o from public.bus_operators where id=p_operator for update;
    if o.id is null or o.applicant_id is distinct from auth.uid() or o.is_simulated then
      raise exception 'not-your-operator' using errcode='42501'; end if;
    if o.status not in ('pending','rejected') then raise exception 'application-not-editable' using errcode='22023'; end if;
  end if;
  if o.id is null then
    insert into public.bus_operators(applicant_id,name,phone,address,license_no,description)
      values(auth.uid(),btrim(p->>'name'),btrim(p->>'phone'),btrim(p->>'address'),nullif(btrim(p->>'license'),''),btrim(coalesce(p->>'description','')))
      returning id into v_id;
    v_action:='submitted';
  else
    if exists(select 1 from public.bus_operators where applicant_id=auth.uid() and status='pending' and id<>o.id) then
      raise exception 'application-pending' using errcode='23505'; end if;
    v_id:=o.id;
    v_action:=case when o.status='rejected' then 'resubmitted' else 'updated' end;
    update public.bus_operators set name=btrim(p->>'name'),phone=btrim(p->>'phone'),address=btrim(p->>'address'),
      license_no=nullif(btrim(p->>'license'),''),description=btrim(coalesce(p->>'description','')),status='pending',reviewed_at=null
      where id=v_id;
  end if;
  insert into public.bus_partner_profiles(operator_id,legal_name,tax_code,contact_name,contact_email,fleet_size,service_area,accepted_version,accepted_at)
    values(v_id,btrim(p->>'legal_name'),btrim(coalesce(p->>'tax_code','')),btrim(p->>'contact_name'),lower(btrim(p->>'contact_email')),
      v_fleet,btrim(p->>'service_area'),'bus-partner-v1',now())
    on conflict(operator_id) do update set legal_name=excluded.legal_name,tax_code=excluded.tax_code,
      contact_name=excluded.contact_name,contact_email=excluded.contact_email,fleet_size=excluded.fleet_size,service_area=excluded.service_area,
      accepted_version=excluded.accepted_version,accepted_at=excluded.accepted_at,updated_at=now();
  insert into public.bus_application_events(operator_id,actor_id,action) values(v_id,auth.uid(),v_action);
  return v_id;
end $$;
revoke all on function public.bus_submit_application(uuid,jsonb) from public,anon;
grant execute on function public.bus_submit_application(uuid,jsonb) to authenticated;

create function private.bus_review_audit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not new.is_simulated and new.status<>old.status and new.status in ('approved','rejected','suspended') then
    insert into public.bus_application_events(operator_id,actor_id,action,note)
      values(new.id,auth.uid(),new.status,left(new.review_note,2000));
  end if;
  return new;
end $$;
revoke all on function private.bus_review_audit() from public,anon,authenticated;
create trigger bus_review_audit after update of status on public.bus_operators for each row execute function private.bus_review_audit();

create function public.bus_partner_application(p_operator uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o public.bus_operators;
begin
  select * into o from public.bus_operators where id=p_operator;
  if o.id is null or not coalesce(public.is_admin() or o.applicant_id=auth.uid() or private.bus_role(o.id)='owner',false) then
    raise exception 'not-your-operator' using errcode='42501'; end if;
  return jsonb_build_object('id',o.id,'name',o.name,'phone',o.phone,'address',o.address,'license',o.license_no,
    'description',o.description,'status',o.status,'review_note',o.review_note,
    'profile',(select to_jsonb(p)-'operator_id' from public.bus_partner_profiles p where operator_id=o.id),
    'history',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'action',e.action,'note',e.note,'created_at',e.created_at) order by e.created_at,e.id)
      from public.bus_application_events e where e.operator_id=o.id),'[]'::jsonb));
end $$;
revoke all on function public.bus_partner_application(uuid) from public,anon;
grant execute on function public.bus_partner_application(uuid) to authenticated;

create function public.bus_operator_directory() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'description',o.description,'is_simulated',o.is_simulated,
    'routes',(select count(*) from public.bus_routes r where r.operator_id=o.id and r.published),
    'vehicles',(select count(*) from public.bus_vehicles v where v.operator_id=o.id and v.active)) order by o.is_simulated,o.name),'[]'::jsonb)
  from public.bus_operators o where o.status='approved' and exists(select 1 from public.bus_routes r where r.operator_id=o.id and r.published)
$$;
create function public.bus_operator_profile(p_operator uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o public.bus_operators;
begin
  select * into o from public.bus_operators where id=p_operator and status='approved';
  if o.id is null then raise exception 'operator-unavailable' using errcode='P0002'; end if;
  return jsonb_build_object('id',o.id,'name',o.name,'description',o.description,'phone',case when not o.is_simulated then o.phone end,
    'address',o.address,'is_simulated',o.is_simulated,
    'routes',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'from_stop',r.from_stop,'from_name',r.from_name,
      'to_stop',r.to_stop,'to_name',r.to_name,'pickup',r.pickup,'dropoff',r.dropoff,'duration_minutes',r.duration_minutes,'free_cancel_hours',r.free_cancel_hours)
      order by r.from_name,r.to_name) from public.bus_routes r where r.operator_id=o.id and r.published),'[]'::jsonb),
    'vehicles',coalesce((select jsonb_agg(jsonb_build_object('name',v.name,'kind',v.kind,'seat_count',v.seat_count) order by v.name)
      from public.bus_vehicles v where v.operator_id=o.id and v.active),'[]'::jsonb));
end $$;
revoke all on function public.bus_operator_directory(),public.bus_operator_profile(uuid) from public;
grant execute on function public.bus_operator_directory(),public.bus_operator_profile(uuid) to anon,authenticated;

notify pgrst,'reload schema';
commit;
