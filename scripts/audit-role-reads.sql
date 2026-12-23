-- Only seeded accounts. No writes or login sessions. Run with Supabase CLI db query --linked.
begin read only;
set local statement_timeout = '18s';
do $audit$
declare
  subject record;
  hotel uuid;
  bus uuid;
  bus_owner uuid;
  other_bus uuid;
  org uuid;
  result jsonb := '{}';
  checks jsonb;
  item jsonb;
  probe text;
  payload jsonb;
  catalog jsonb;
begin
  select property_id into strict hotel from public.property_managers where user_id='d0000000-0000-4000-8000-000000000002' order by property_id limit 1;
  select operator_id into strict org from public.tour_members where user_id='d0000000-0000-4000-8000-000000000003' order by operator_id limit 1;
  select m.operator_id,m.user_id into strict bus,bus_owner from public.bus_members m join public.bus_operators b on b.id=m.operator_id join auth.users a on a.id=m.user_id where b.name ilike '%demo%' and b.status='approved' and m.role='owner' and a.email like '%.test' order by m.operator_id limit 1;
  select id into strict other_bus from public.bus_operators where name ilike '%demo%' and id<>bus order by id limit 1;
  -- Catalog preview only. bus_operator_overview expires holds, so do not call it.
  catalog := jsonb_build_object(
        'routes',(select jsonb_agg(to_jsonb(r)) from (select id,from_name,to_name,pickup,dropoff,duration_minutes,published from public.bus_routes where operator_id=bus order by created_at limit 25) r),
        'vehicles',(select jsonb_agg(to_jsonb(v)) from (select id,name,kind,seat_count,active,layout from public.bus_vehicles where operator_id=bus limit 12) v));
  set local role authenticated;
  if current_user <> 'authenticated' or current_setting('transaction_read_only') <> 'on' then raise exception 'invalid audit context'; end if;
  for subject in select * from (values
    ('admin','d0000000-0000-4000-8000-000000000006'::uuid),
    ('guest','d0000000-0000-4000-8000-000000000005'::uuid),
    ('hotel','d0000000-0000-4000-8000-000000000001'::uuid),
    ('staff','d0000000-0000-4000-8000-000000000002'::uuid),
    ('tour','d0000000-0000-4000-8000-000000000003'::uuid),
    ('guide','d0000000-0000-4000-8000-000000000004'::uuid),
    ('bus',bus_owner)) as roles(kind,uid)
  loop
    perform set_config('request.jwt.claim.sub',subject.uid::text,true);
    if auth.uid() is distinct from subject.uid then raise exception 'uid mismatch'; end if;
    checks := jsonb_build_object('admin',public.is_admin(),
      'hotelRole',(select role from public.property_managers where property_id=hotel and user_id=auth.uid()),
      'tourRole',(select role from public.tour_members where operator_id=org and user_id=auth.uid()),
      'busCount',jsonb_array_length(public.bus_my_operators()));
    item := '{}';
    foreach probe in array array['admin_overview','admin_partner_overview','property_statement','property_team','bus_team','other_bus_team','tour_guide_manifest'] loop
      begin
        payload := case probe
          when 'admin_overview' then public.admin_overview()
          when 'admin_partner_overview' then public.admin_partner_overview()
          when 'property_statement' then public.property_statement(hotel)
          when 'property_team' then public.property_team(hotel)
          when 'bus_team' then public.bus_team(bus)
          when 'other_bus_team' then public.bus_team(other_bus)
          when 'tour_guide_manifest' then public.tour_guide_manifest() end;
        checks := checks || jsonb_build_object(probe,case when payload is null then 'null' when jsonb_typeof(payload)='array' then jsonb_array_length(payload)::text else jsonb_typeof(payload) end);
        if (subject.kind='admin' and probe in ('admin_overview','admin_partner_overview')) or (subject.kind='hotel' and probe='property_statement') then
          item := item || jsonb_build_object(probe,payload);
        end if;
      exception when others then checks := checks || jsonb_build_object(probe,sqlstate);
      end;
    end loop;
    if subject.kind in ('hotel','staff') then
      item := item || jsonb_build_object('property',(select jsonb_build_object('id',id,'name',name,'hotel_place_id',hotel_place_id,'active',active,'inventory_enabled',inventory_enabled) from public.properties where id=hotel),
      'rooms',(select jsonb_agg(to_jsonb(r)) from public.room_inventory r where property_id=hotel));
    elsif subject.kind in ('tour','guide') then
      item := item || jsonb_build_object('operator',(select jsonb_build_object('id',id,'name',name,'status',status,'cities',cities) from public.tour_operators where id=org),
        'tours',(select jsonb_agg(jsonb_build_object('id',id,'title',title,'operator_id',operator_id,'published',published)) from public.tours where operator_id=org),
        'departures',(select jsonb_agg(to_jsonb(d)) from (select id,tour_id,starts_at,ends_at,status,capacity from public.tour_departures where tour_id in (select id from public.tours where operator_id=org) order by starts_at desc limit 80) d));
    elsif subject.kind='bus' then
      item := item || jsonb_build_object('operator',(select jsonb_build_object('id',o->'id','name',o->'name','role',o->'role','status',o->'status','is_simulated',o->'is_simulated') from jsonb_array_elements(public.bus_my_operators()) o where o->>'id'=bus::text),
        'catalog',catalog);
    end if;
    result := result || jsonb_build_object(subject.kind,item || jsonb_build_object('checks',checks));
  end loop;
  perform set_config('foodtrip.role_audit',result::text,true);
end $audit$;
select current_setting('foodtrip.role_audit')::jsonb as report;
rollback;
