-- Real linked database, synthetic seat hold only; all fixtures rolled back.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
create temporary table coverage_checks(name text,passed boolean) on commit drop;
create function pg_temp.verify_coverage(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Bus coverage audit failed: %',name; end if;
insert into coverage_checks values(name,true); end $$;
do $audit$
declare stop record; outbound jsonb; repeated jsonb; t jsonb; ticket jsonb; customer uuid; seat text; target uuid; route uuid; d date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date+360;
begin
  perform pg_temp.verify_coverage((select count(*)=67 from private.bus_demo_stops),'all 67 selector stops are present');
  for stop in select slug from private.bus_demo_stops where slug<>'ho-chi-minh-city' loop
    outbound:=public.bus_search('ho-chi-minh-city',stop.slug,d);
    perform pg_temp.verify_coverage(jsonb_array_length(outbound)>=4,'outbound coverage: '||stop.slug);
    perform pg_temp.verify_coverage(jsonb_array_length(public.bus_search(stop.slug,'ho-chi-minh-city',d))>=4,'return coverage: '||stop.slug);
  end loop;
  outbound:=public.bus_search('ho-chi-minh-city','hai-phong',d);
  repeated:=public.bus_search('ho-chi-minh-city','hai-phong',d);
  perform pg_temp.verify_coverage(outbound=repeated,'repeated searches preserve departure IDs, fares and seats');
  t:=outbound->0;target:=(t->>'id')::uuid;
  select layout->'seats'->0->>'code' into seat from public.bus_trips where id=target;
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test';
  perform set_config('request.jwt.claim.sub',customer::text,true);
  ticket:=public.bus_reserve(target,array[seat],'Demo coverage rollback','0900000000','online',gen_random_uuid(),(t->>'price')::bigint);
  perform pg_temp.verify_coverage((public.bus_search('ho-chi-minh-city','hai-phong',d)->0->>'seats_left')::int=(t->>'seats_left')::int-1,'new route holds seats in normal ticket tables');
  perform pg_temp.verify_coverage(not (ticket->>'is_simulated')::boolean,'existing normal Demo checkout is preserved');
  update public.bus_trips set status='closed' where id=target;
  perform pg_temp.verify_coverage(not exists(select 1 from jsonb_array_elements(public.bus_search('ho-chi-minh-city','hai-phong',d)) x where x->>'id'=target::text),'search never reopens a closed departure');
  select route_id into route from public.bus_trips where id=target;
  update public.bus_routes set published=false where id=route;
  perform pg_temp.verify_coverage(jsonb_array_length(public.bus_search('ho-chi-minh-city','hai-phong',d))=0,'search never republishes a paused coverage route');
  perform pg_temp.verify_coverage(jsonb_array_length(public.bus_search('unknown','hanoi',d))=0,'unknown stops do not generate inventory');
  perform pg_temp.verify_coverage(jsonb_array_length(public.bus_search('hanoi','hanoi',d))=0,'same stop cannot generate a route');
end $audit$;
select * from coverage_checks;
rollback;
