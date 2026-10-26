-- Read-only production diagnosis; run in Supabase SQL Editor.
select jobid,jobname,schedule,active from cron.job where jobname='robots-helper-daily-lifecycle';
select r.runid,r.status,r.start_time,r.end_time
  from cron.job_run_details r join cron.job j on j.jobid=r.jobid
  where j.jobname='robots-helper-daily-lifecycle' order by r.start_time desc limit 10;
select public.read_daily_lifecycle_dispatch_health();
select public.read_daily_lifecycle_schedule_state();
-- Never select Vault values or pg_net request headers when sharing diagnostic results.
