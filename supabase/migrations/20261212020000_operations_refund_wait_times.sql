begin;
set local lock_timeout='5s';
-- Age a refund from the cancellation/refund notification, never order creation.
-- Legacy rows without an observable start remain unknown, not falsely overdue.
do $patch$
declare f text;
begin
  f:=pg_get_functiondef('public.admin_ecosystem_operations()'::regprocedure);
  if position('coalesce(b.cancelled_at,b.created_at)' in f)=0 or position('min(coalesce(k.cancelled_at,k.created_at))' in f)=0 then
    raise exception 'refund-wait-formula-missing';
  end if;
  f:=replace(f,'coalesce(b.cancelled_at,b.created_at)',
    'coalesce(b.cancelled_at,(select min(n.created_at) from public.notifications n where n.ref=b.id::text and n.kind=''refund.pending''))');
  execute replace(f,'min(coalesce(k.cancelled_at,k.created_at))','min(coalesce(k.cancelled_at,k.hold_until))');
end $patch$;
notify pgrst,'reload schema';
commit;
