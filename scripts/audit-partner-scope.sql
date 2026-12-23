-- Compare visible IDs with the expected scope. No reservation data is returned.
begin read only;
set local statement_timeout = '30s';
do $audit$
declare
  actor record;
  expected uuid[];
  actual uuid[];
  report jsonb := '{}';
  mismatches integer := 0;
  positive integer := 0;
  checked integer := 0;
  category text;
begin
  for category in select unnest(array['tour','hotel']) loop
    mismatches := 0; positive := 0; checked := 0;
    for actor in
      select distinct a.id from auth.users a where a.email like '%@demo.example.test'
      and not exists(select 1 from public.admin_users where user_id=a.id)
      and (case when category='tour' then exists(select 1 from public.tour_members where user_id=a.id)
        else exists(select 1 from public.property_managers where user_id=a.id) end)
    loop
      if category='tour' then
        select array_agg(r.id order by r.id) into expected from public.tour_reservations r where r.user_id=actor.id or exists(
          select 1 from public.tour_departures d join public.tours t on t.id=d.tour_id join public.tour_members m on m.operator_id=t.operator_id
          where d.id=r.departure_id and m.user_id=actor.id and m.role in ('owner','manager'));
      else
        select array_agg(b.id order by b.id) into expected from public.bookings b where b.user_id=actor.id or exists(
          select 1 from public.property_managers m join public.properties p on p.id=m.property_id where m.user_id=actor.id and p.hotel_place_id=b.hotel_place_id);
      end if;
      set local role authenticated;
      perform set_config('request.jwt.claim.sub',actor.id::text,true);
      if auth.uid() is distinct from actor.id or current_user <> 'authenticated' then raise exception 'context'; end if;
      if category='tour' then
        select array_agg(id order by id) into actual from public.tour_reservations;
      else
        select array_agg(id order by id) into actual from public.bookings;
      end if;
      reset role;
      if actual is distinct from expected then mismatches := mismatches+1; end if;
      if actual is not null then positive := positive+1; end if;
      checked := checked+1;
    end loop;
    report := report || jsonb_build_object(category,jsonb_build_object('accounts',checked,'nonempty',positive,'mismatches',mismatches));
  end loop;
  perform set_config('foodtrip.scope_report',report::text,true);
end $audit$;
select current_setting('foodtrip.scope_report')::jsonb as report;
rollback;
