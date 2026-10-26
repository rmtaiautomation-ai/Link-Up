-- Phase 8: service-only scheduler dispatch and bounded health inspection.
-- Apply after 20261026000100_daily_client_rollout.sql.
-- Requires existing pg_net and Vault. Does not activate a schedule or change meetings.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create table if not exists public.daily_lifecycle_dispatches (
  request_id bigint primary key,
  dispatched_at timestamptz not null default now()
);
create index if not exists daily_lifecycle_dispatches_time on public.daily_lifecycle_dispatches(dispatched_at);
alter table public.daily_lifecycle_dispatches enable row level security;
revoke all on public.daily_lifecycle_dispatches from public,anon,authenticated,service_role;
grant select on public.daily_lifecycle_dispatches to service_role;

create or replace function public.dispatch_daily_lifecycle()
returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare worker_url text; worker_secret text; request_id bigint;
begin
  -- A changed Vault URL must not redirect the bearer to an arbitrary destination.
  select decrypted_secret into strict worker_url from vault.decrypted_secrets where name='daily_lifecycle_worker_url';
  select decrypted_secret into strict worker_secret from vault.decrypted_secrets where name='daily_lifecycle_cron_secret';
  if worker_url is null or worker_url<>'https://robots-helper-two.vercel.app/api/cron/daily-lifecycle'
    or worker_secret is null or length(worker_secret)<32 or worker_secret ~ '[[:space:]]' then
    raise exception 'Daily lifecycle scheduler configuration is invalid.' using errcode='22023';
  end if;
  request_id:=net.http_post(url:=worker_url,
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||worker_secret),
    body:='{}'::jsonb,timeout_milliseconds:=60000);
  insert into public.daily_lifecycle_dispatches(request_id) values(request_id);
  -- Retain this job's request IDs only; never prune another job's history.
  delete from public.daily_lifecycle_dispatches where dispatched_at<now()-interval '7 days';
  return request_id;
exception when no_data_found or too_many_rows then
  raise exception 'Configure exactly one Daily lifecycle URL and secret in Vault.' using errcode='22023';
end;
$$;

create or replace function public.read_daily_lifecycle_dispatch_health()
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare row record; body jsonb; state text; result jsonb:='[]'::jsonb; counts jsonb;
begin
  for row in
    select d.request_id,d.dispatched_at,r.status_code,r.timed_out,r.content,
      r.id is not null response_found,exists(select 1 from net.http_request_queue q where q.id=d.request_id) queued
    from public.daily_lifecycle_dispatches d left join net._http_response r on r.id=d.request_id
    order by d.dispatched_at desc,d.request_id desc limit 10
  loop
    body:=null; counts:=null;
    begin body:=row.content::jsonb; exception when invalid_text_representation then body:=null; end;
    -- Only expose validated worker counts, never HTTP headers or arbitrary bodies.
    if jsonb_typeof(body)='object' and body->>'checked' ~ '^[0-3]$'
      and body->>'retired' ~ '^[0-3]$' and body->>'pending' ~ '^[0-3]$' then
      if (body->>'retired')::integer+(body->>'pending')::integer<=(body->>'checked')::integer then
        counts:=jsonb_build_object('checked',(body->>'checked')::integer,
          'retired',(body->>'retired')::integer,'pending',(body->>'pending')::integer);
      end if;
    end if;
    state:=case when row.timed_out then 'timeout'
      when row.response_found and row.status_code=200 and counts is not null
        then case when (counts->>'pending')::integer>0 then 'retry_pending' else 'completed' end
      when row.response_found then 'failed'
      when row.queued then 'queued'
      when row.dispatched_at>now()-interval '2 minutes' then 'awaiting_response'
      else 'response_unavailable' end;
    result:=result||jsonb_build_array(jsonb_build_object('requestId',row.request_id,
      'dispatchedAt',row.dispatched_at,'state',state,'httpStatus',row.status_code,'counts',counts));
  end loop;
  return result;
end;
$$;

create or replace function public.read_daily_lifecycle_schedule_state()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare job record; latest record;
begin
  if to_regclass('cron.job') is null then return jsonb_build_object('configured',false); end if;
  select jobid,active,schedule into job from cron.job where jobname='robots-helper-daily-lifecycle';
  if not found then return jsonb_build_object('configured',false); end if;
  select status,start_time,end_time into latest from cron.job_run_details
    where jobid=job.jobid order by start_time desc limit 1;
  return jsonb_build_object('configured',true,'active',job.active,'schedule',job.schedule,
    'lastRunStatus',latest.status,'lastRunStartedAt',latest.start_time,'lastRunEndedAt',latest.end_time);
end;
$$;
revoke all on function public.dispatch_daily_lifecycle(),public.read_daily_lifecycle_dispatch_health(),
  public.read_daily_lifecycle_schedule_state() from public,anon,authenticated;
grant execute on function public.dispatch_daily_lifecycle(),public.read_daily_lifecycle_dispatch_health(),
  public.read_daily_lifecycle_schedule_state() to service_role;
commit;
