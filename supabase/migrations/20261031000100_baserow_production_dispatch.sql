-- Module 13: bounded production dispatch and sanitized service-only monitoring.
-- Apply after 20261030000300. No source activation, backfill or schedule.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
create table if not exists public.crm_baserow_dispatches (
  request_id bigint primary key,
  worker text not null check(worker in ('baserow-enrichment','baserow-profiles')),
  dispatched_at timestamptz not null default now()
);
create index if not exists crm_baserow_dispatches_time on public.crm_baserow_dispatches(dispatched_at);
alter table public.crm_baserow_dispatches enable row level security;
revoke all on public.crm_baserow_dispatches from public,anon,authenticated,service_role;
grant select on public.crm_baserow_dispatches to service_role;

create or replace function public.dispatch_crm_baserow_workers()
returns jsonb language plpgsql security definer set search_path=pg_catalog set lock_timeout='1s' as $$
declare s public.crm_baserow_sources; origin text; secret text; target_worker text; dispatch_id bigint; queued integer:=0;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('robots-helper-baserow-dispatch',0)) then
    return jsonb_build_object('status','busy','queued',0);
  end if;
  select * into s from public.crm_baserow_sources where org_id='8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid
    and instance_origin='https://baserow-robotshelper.freeddns.org' and database_id=263 and company_table_id=847;
  if not found or not s.enabled then return jsonb_build_object('status','disabled','queued',0); end if;
  if s.starts_at is null or s.schema_hash is null or s.mapping_version<>1 then
    raise exception 'Company source configuration is invalid.' using errcode='22023';
  end if;
  select decrypted_secret into strict origin from vault.decrypted_secrets where name='baserow_worker_origin';
  select decrypted_secret into strict secret from vault.decrypted_secrets where name='baserow_cron_secret';
  if origin is distinct from 'https://robots-helper-two.vercel.app' or secret is null
    or length(secret)<32 or secret ~ '[[:space:]]' then
    raise exception 'Company worker dispatch configuration is invalid.' using errcode='22023';
  end if;
  foreach target_worker in array array['baserow-enrichment','baserow-profiles'] loop
    if target_worker='baserow-profiles' and not s.profiles_enabled then continue; end if;
    -- A previous HTTP call gets time to complete before another is queued.
    -- Row/job leases independently protect publication if a provider is slow.
    if exists(select 1 from public.crm_baserow_dispatches d
      where d.worker=target_worker and d.dispatched_at>clock_timestamp()-interval '90 seconds'
        and not exists(select 1 from net._http_response r where r.id=d.request_id)) then continue; end if;
    dispatch_id:=net.http_post(url:=origin||'/api/cron/'||target_worker,
      headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||secret),
      body:='{}'::jsonb,timeout_milliseconds:=55000);
    insert into public.crm_baserow_dispatches(request_id,worker) values(dispatch_id,target_worker);
    queued:=queued+1;
  end loop;
  -- Only this integration's old receipts, bounded to avoid an unbounded prune.
  delete from public.crm_baserow_dispatches where request_id in (
    select d.request_id from public.crm_baserow_dispatches d
    where d.dispatched_at<clock_timestamp()-interval '7 days' order by d.dispatched_at limit 1000);
  return jsonb_build_object('status',case when queued=0 then 'busy' else 'queued' end,'queued',queued);
exception when no_data_found or too_many_rows then
  raise exception 'Configure exactly one company worker origin and secret in Vault.' using errcode='22023';
end;
$$;

create or replace function public.read_crm_baserow_dispatch_health()
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare item record; payload jsonb; worker_status text; claimed integer; state text; output jsonb:='[]';
begin
  for item in select d.request_id,d.worker,d.dispatched_at,r.status_code,r.timed_out,r.content,
    r.id is not null as response_found,exists(select 1 from net.http_request_queue q where q.id=d.request_id) as queued
    from public.crm_baserow_dispatches d left join net._http_response r on r.id=d.request_id
    order by d.dispatched_at desc,d.request_id desc limit 20
  loop
    payload:=null;worker_status:=null;claimed:=null;
    begin payload:=item.content::jsonb; exception when invalid_text_representation then payload:=null; end;
    if jsonb_typeof(payload)='object' and payload->>'status' in
      ('idle','disabled','completed','review_required','retry','failed','cancelled','lease_lost') and payload->>'claimed' in ('0','1') then
      if ((payload->>'status' in ('idle','disabled'))=(payload->>'claimed'='0')) then
        worker_status:=payload->>'status';claimed:=(payload->>'claimed')::integer;
      end if;
    end if;
    state:=case when item.timed_out then 'timeout'
      when item.response_found and item.status_code=200 and worker_status is not null then
        case when worker_status='retry' then 'retry_pending' when worker_status in ('idle','completed') then 'completed' else worker_status end
      when item.response_found then 'failed' when item.queued then 'queued'
      when item.dispatched_at>clock_timestamp()-interval '2 minutes' then 'awaiting_response' else 'response_unavailable' end;
    output:=output||jsonb_build_array(jsonb_build_object('requestId',item.request_id,'worker',item.worker,
      'dispatchedAt',item.dispatched_at,'httpStatus',item.status_code,'state',state,'workerStatus',worker_status,'claimed',claimed));
  end loop;
  return output;
end;
$$;

create or replace function public.read_crm_baserow_schedule_state()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare job record; latest record;
begin
  if to_regclass('cron.job') is null then return jsonb_build_object('configured',false); end if;
  select jobid,active,schedule into job from cron.job where jobname='robots-helper-baserow';
  if not found then return jsonb_build_object('configured',false); end if;
  select status,start_time,end_time into latest from cron.job_run_details where jobid=job.jobid order by start_time desc limit 1;
  return jsonb_build_object('configured',true,'active',job.active,'schedule',job.schedule,
    'lastRunStatus',latest.status,'lastRunStartedAt',latest.start_time,'lastRunEndedAt',latest.end_time);
end;
$$;
revoke all on function public.dispatch_crm_baserow_workers(),public.read_crm_baserow_dispatch_health(),public.read_crm_baserow_schedule_state() from public,anon,authenticated;
grant execute on function public.dispatch_crm_baserow_workers(),public.read_crm_baserow_dispatch_health(),public.read_crm_baserow_schedule_state() to service_role;
commit;
