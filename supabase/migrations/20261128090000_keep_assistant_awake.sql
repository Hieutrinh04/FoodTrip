-- The self-trained assistant model runs on Render's free plan, which sleeps
-- after 15 idle minutes; the first question after that waits over a minute
-- (the assistant answers from its rules meanwhile). A GET every 10 minutes
-- keeps it awake. One service running all month stays inside Render's 750
-- free hours. The address is public; the model's token is not needed for /.
-- To stop: select cron.unschedule('ft-keep-assistant-awake');
select cron.schedule('ft-keep-assistant-awake', '*/10 * * * *',
  $$select net.http_get(url := 'https://foodtrip-assistant.onrender.com/', timeout_milliseconds := 60000)$$);
