-- Pause only this job. Does not undo already-dispatched work or change meetings.
select cron.alter_job(job_id:=jobid,active:=false)
  from cron.job where jobname='robots-helper-daily-lifecycle';
select jobid,jobname,schedule,active from cron.job where jobname='robots-helper-daily-lifecycle';
