-- Verify partner onboarding on the linked schema without keeping fake partners,
-- accounts, public listings or notifications. No contact/bank requests.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$
declare
  owner_id uuid:=gen_random_uuid(); admin_id uuid:=gen_random_uuid(); stranger_id uuid:=gen_random_uuid();
  op uuid; result jsonb; fields jsonb;
begin
  insert into auth.users(id,aud,role,email) values
    (owner_id,'authenticated','authenticated',owner_id||'@example.test'),
    (admin_id,'authenticated','authenticated',admin_id||'@example.test'),
    (stranger_id,'authenticated','authenticated',stranger_id||'@example.test');
  insert into public.admin_users(user_id) values(admin_id);
  fields:=jsonb_build_object('name','QA rollback partnership','legal_name','QA rollback business','contact_name','QA private contact',
    'contact_email','qa-private@example.test','phone','0900000000','address','QA office address','fleet_size',3,
    'service_area','Hanoi - Sapa','accepted',true,'description','QA rollback only');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  op:=public.bus_submit_application(null,fields);
  if public.bus_submit_application(null,fields)<>op then raise exception 'duplicate-application-failed'; end if;
  if public.bus_partner_application(op)->>'status'<>'pending' then raise exception 'pending-application-failed'; end if;
  perform set_config('request.jwt.claim.sub',stranger_id::text,true);
  begin
    perform public.bus_partner_application(op);
    raise exception 'application-isolation-failed';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform public.admin_set_bus_operator(op,'rejected','QA please revise the service area',null);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform public.bus_submit_application(op,fields||'{"service_area":"Hanoi - Sapa - Ninh Binh"}'::jsonb);
  result:=public.bus_partner_application(op);
  if not exists(select 1 from jsonb_array_elements(result->'history') e where e->>'action'='resubmitted') then raise exception 'application-history-failed'; end if;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform public.admin_set_bus_operator(op,'approved','QA partnership approved',10);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  if not exists(select 1 from jsonb_array_elements(public.bus_my_operators()) o where o->>'id'=op::text and o->>'role'='owner') then raise exception 'owner-role-failed'; end if;
  result:=public.bus_operator_profile(op);
  if result::text like '%qa-private@example.test%' or result::text like '%QA private contact%' then raise exception 'public-profile-privacy-failed'; end if;
  begin
    perform public.bus_submit_application(op,fields);
    raise exception 'approved-profile-resubmission-failed';
  exception when invalid_parameter_value then null; end;
end $$;
rollback;
select 'PASS: partner application, duplicate prevention, private contacts, rejection, revision history, approval, owner role and public-profile privacy; test data rolled back' as result;
