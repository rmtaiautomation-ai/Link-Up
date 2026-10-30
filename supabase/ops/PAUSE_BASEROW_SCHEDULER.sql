-- Pauses only Module 13 dispatch. Already queued work may finish.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$
declare item record;
begin
  for item in select jobid from cron.job where jobname='robots-helper-baserow' loop
    perform cron.alter_job(item.jobid,active:=false);
  end loop;
end;
$$;
commit;
select public.read_crm_baserow_schedule_state();
