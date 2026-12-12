-- Expiry notices must not depend on the customer keeping the ticket open.
begin;
select cron.schedule('ft-expire-flight-demo-holds','* * * * *','select private.flight_demo_expire()');
commit;
