-- MANUAL ACTIVATION ONLY: configure and test the worker first, in test mode.
-- Enable pg_cron and pg_net in Supabase Database > Extensions before running.
-- Use Supabase Vault to create these two secrets (never commit their values):
-- booking_email_worker_url = https://YOUR-PRODUCTION-ORIGIN/api/cron/booking-emails
-- booking_email_cron_secret = same random 32+ character value as Vercel BOOKING_EMAIL_CRON_SECRET
-- Keep BOOKING_EMAIL_MODE=test until dedicated-recipient live checks pass.

do $$
declare v_url text; v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'booking_email_worker_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'booking_email_cron_secret';
  if v_url is null or v_url !~ '^https://[^/]+/api/cron/booking-emails$' or length(coalesce(v_secret,'')) < 32 then
    raise exception 'Configure the worker URL and matching 32+ character secret in Supabase Vault first.';
  end if;
end;
$$;

select cron.unschedule(jobid) from cron.job where jobname = 'robots-helper-booking-emails';
select cron.schedule('robots-helper-booking-emails', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'booking_email_worker_url'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'booking_email_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

-- To pause later: select cron.unschedule(jobid) from cron.job where jobname = 'robots-helper-booking-emails';
