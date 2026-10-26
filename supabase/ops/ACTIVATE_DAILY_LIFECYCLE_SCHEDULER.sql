-- Manual production activation after the Phase 8 dispatch migration.
-- Vercel DAILY_LIFECYCLE_CRON_SECRET must already match Supabase Vault.
-- This script creates/updates only robots-helper-daily-lifecycle.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$
begin
  if (select count(*) from vault.decrypted_secrets where name='daily_lifecycle_worker_url')<>1
    or (select count(*) from vault.decrypted_secrets where name='daily_lifecycle_cron_secret')<>1
    or (select count(*) from vault.decrypted_secrets
      where name='daily_lifecycle_worker_url'
      and decrypted_secret='https://robots-helper-two.vercel.app/api/cron/daily-lifecycle')<>1
    or (select count(*) from vault.decrypted_secrets
      where name='daily_lifecycle_cron_secret' and length(decrypted_secret)>=32
      and decrypted_secret !~ '[[:space:]]')<>1 then
    raise exception 'Configure the Daily lifecycle URL and matching Vercel secret in Vault first.';
  end if;
  if to_regprocedure('public.dispatch_daily_lifecycle()') is null then
    raise exception 'Apply the Phase 8 dispatch migration first.';
  end if;
end;
$$;
-- A repeated schedule with this same name updates that job; unrelated jobs stay intact.
select cron.schedule('robots-helper-daily-lifecycle','* * * * *','select public.dispatch_daily_lifecycle();');
commit;

select jobid,jobname,schedule,active from cron.job where jobname='robots-helper-daily-lifecycle';
-- A successful cron run means an HTTP request was queued, not that cleanup succeeded.
-- Inspect actual HTTP outcome separately using the health function below.
select public.read_daily_lifecycle_dispatch_health();
