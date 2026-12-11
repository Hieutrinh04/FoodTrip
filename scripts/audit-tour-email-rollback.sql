-- Exercise queue persistence only. No network call or real email. Roll back all fixtures.
begin;
set local lock_timeout='5s';
set local statement_timeout='45s';
create temporary table email_checks(name text,passed boolean) on commit drop;
create function pg_temp.check_email(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Email audit failed: %',name; end if;
insert into email_checks values(name,true); end $$;
do $audit$
declare customer uuid; a public.notifications; b public.notifications; payload jsonb; result jsonb; counts int;
begin
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test';
  -- Isolate existing queued messages for this transaction; none is sent/changed on commit.
  update public.notifications set email_claimed_at=now() where email_status='pending';
  insert into public.notifications(user_id,kind,title,body) values(customer,'qa.email','QA email rollback','No delivery') returning * into a;
  select * into b from public.claim_notification_emails_v2(1);
  perform pg_temp.check_email(b.id=a.id and b.email_claim_token is not null,'fixture claimed with a unique lease');
  select count(*) into counts from public.claim_notification_emails_v2(1);
  perform pg_temp.check_email(counts=0,'parallel worker cannot reclaim active batch');
  payload:=jsonb_build_object('to','qa@foodtrip.example.test','subject','QA','html','<p>QA</p>');
  result:=public.prepare_notification_email(b.id,b.email_claim_token,payload);
  perform pg_temp.check_email(result->'payload'=payload,'payload persisted before provider request');
  result:=public.prepare_notification_email(b.id,b.email_claim_token,payload||'{"subject":"changed"}'::jsonb);
  perform pg_temp.check_email(result->'payload'=payload,'retry preserves identical provider payload');
  update public.notifications set email_claimed_at=now()-interval '6 minutes' where id=a.id;
  select * into a from public.claim_notification_emails_v2(1);
  perform pg_temp.check_email(a.id=b.id and a.email_claim_token<>b.email_claim_token,'abandoned claim recovers with a new lease');
  perform pg_temp.check_email(not public.finish_notification_email(b.id,b.email_claim_token,'sent',null,'QA-OLD'),'old worker cannot acknowledge a recovered claim');
  perform pg_temp.check_email(public.finish_notification_email(a.id,a.email_claim_token,'pending','provider-http-429'),'temporary provider errors release for delayed retry');
  perform pg_temp.check_email((select email_next_attempt_at>now() and email_status='pending' from public.notifications where id=a.id),'retry backoff is persisted');
  update public.notifications set email_next_attempt_at=now()-interval '1 minute' where id=a.id;
  select * into b from public.claim_notification_emails_v2(1);
  perform pg_temp.check_email(public.finish_notification_email(b.id,b.email_claim_token,'sent',null,'QA-PROVIDER-ID'),'winning lease stores provider acceptance');
  perform pg_temp.check_email((select email_provider_id='QA-PROVIDER-ID' and email_status='sent' from public.notifications where id=b.id),'provider acceptance id is durable');
  insert into public.notifications(user_id,kind,title,body,email_first_attempt_at) values(customer,'qa.email','QA old retry','No delivery',now()-interval '24 hours') returning * into a;
  perform public.claim_notification_emails_v2(1);
  perform pg_temp.check_email((select email_status='failed' from public.notifications where id=a.id),'expired idempotency window never resends');
end $audit$;
select * from email_checks;
rollback;
