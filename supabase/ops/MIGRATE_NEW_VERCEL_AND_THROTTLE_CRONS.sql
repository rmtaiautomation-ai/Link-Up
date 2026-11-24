-- =============================================================================
-- LinkUp: Migrate Supabase Cron Dispatchers to New Vercel Account + ~95% CPU Cut
-- =============================================================================
-- HOW TO USE (once your new Vercel project is deployed):
--   1. Replace 'https://YOUR-NEW-APP.vercel.app' below (1 place!) with your new
--      Vercel URL (no trailing slash).
--   2. Paste this entire script into the Supabase SQL Editor and click Run.
--
-- WHAT IT DOES:
--   - Updates Vault URLs (daily_lifecycle_worker_url & baserow_worker_origin)
--     to point to your new Vercel deployment.
--   - Upgrades dispatch_daily_lifecycle() & dispatch_crm_baserow_workers() to
--     check inside Postgres first whether there is pending work — so idle ticks
--     make ZERO HTTP calls to Vercel (0 Vercel Fluid CPU when idle!).
--   - Changes cron schedules from every 1 minute (* * * * *) to:
--       * robots-helper-daily-lifecycle : every 5 minutes  (*/5 * * * *)
--       * robots-helper-baserow         : every 10 minutes (*/10 * * * *)
--   - Also slows robots-helper-booking-emails (if present) to every 5 minutes.
-- =============================================================================

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $$
declare
  -- >>> STEP 1: REPLACE THIS ONE LINE WITH YOUR NEW VERCEL URL (no trailing slash) <<<
  v_new_origin constant text := 'https://YOUR-NEW-APP.vercel.app';
  v_daily_id uuid;
  v_baserow_id uuid;
  v_booking_job record;
begin
  if v_new_origin = 'https://YOUR-NEW-APP.vercel.app'
     or v_new_origin !~ '^https://[a-z0-9.-]+$' then
    raise exception 'Please set v_new_origin to your real new https://...vercel.app URL (no trailing slash) before running.';
  end if;

  -- 1) Update Vault secrets to the new Vercel origin (if they exist in Vault)
  select id into v_daily_id from vault.secrets where name = 'daily_lifecycle_worker_url' limit 1;
  if v_daily_id is not null then
    perform vault.update_secret(v_daily_id, v_new_origin || '/api/cron/daily-lifecycle');
  end if;

  select id into v_baserow_id from vault.secrets where name = 'baserow_worker_origin' limit 1;
  if v_baserow_id is not null then
    perform vault.update_secret(v_baserow_id, v_new_origin);
  end if;

  -- 2) Recreate dispatch_daily_lifecycle() pinned to the new URL + idle work guard
  execute format($fn$
    create or replace function public.dispatch_daily_lifecycle()
    returns bigint language plpgsql security definer set search_path = pg_catalog as $body$
    declare
      worker_url text;
      worker_secret text;
      request_id bigint;
      has_work boolean;
    begin
      select decrypted_secret into strict worker_url from vault.decrypted_secrets where name = 'daily_lifecycle_worker_url';
      select decrypted_secret into strict worker_secret from vault.decrypted_secrets where name = 'daily_lifecycle_cron_secret';
      if worker_url is null or worker_url <> %L
        or worker_secret is null or length(worker_secret) < 32 or worker_secret ~ '[[:space:]]' then
        raise exception 'Daily lifecycle scheduler configuration is invalid.' using errcode = '22023';
      end if;

      -- Skip calling Vercel completely when there are no Daily rooms needing reconciliation/retirement.
      select exists (
        select 1
        from public.daily_meeting_rooms r
        join public.meetings m on m.id = r.meeting_id and m.org_id = r.org_id
        where not exists (
            select 1 from public.daily_meeting_rooms newer
            where newer.meeting_id = r.meeting_id and newer.generation > r.generation
          )
          and (
            (r.status <> 'retired' and (r.status in ('retiring','pending','failed','provisioning') or not public.daily_meeting_available(m)))
            or (public.daily_meeting_available(m) and r.source_hash <> public.daily_meeting_source_hash(m)
                and (r.status <> 'retired' or r.updated_at <= now() - interval '1 minute'))
          )
          and (r.lease_until is null or r.lease_until <= now())
          and (r.retry_at is null or r.retry_at <= now())
      ) into has_work;

      if not has_work then
        return 0;
      end if;

      request_id := net.http_post(
        url := worker_url,
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || worker_secret),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );
      insert into public.daily_lifecycle_dispatches(request_id) values (request_id);
      delete from public.daily_lifecycle_dispatches where dispatched_at < now() - interval '7 days';
      return request_id;
    exception when no_data_found or too_many_rows then
      raise exception 'Configure exactly one Daily lifecycle URL and secret in Vault.' using errcode = '22023';
    end;
    $body$;
  $fn$, v_new_origin || '/api/cron/daily-lifecycle');

  -- 3) Recreate dispatch_crm_baserow_workers() pinned to the new URL + idle work guard
  execute format($fn$
    create or replace function public.dispatch_crm_baserow_workers()
    returns jsonb language plpgsql security definer set search_path = pg_catalog set lock_timeout = '1s' as $body$
    declare
      s public.crm_baserow_sources;
      origin text;
      secret text;
      target_worker text;
      dispatch_id bigint;
      queued integer := 0;
      has_work boolean;
    begin
      if not pg_try_advisory_xact_lock(hashtextextended('robots-helper-baserow-dispatch', 0)) then
        return jsonb_build_object('status', 'busy', 'queued', 0);
      end if;

      select * into s
      from public.crm_baserow_sources
      where org_id = '8ec2d578-6aa6-4b2f-8525-d8fa80703d6d'::uuid
        and instance_origin = 'https://baserow-robotshelper.freeddns.org'
        and database_id = 263
        and company_table_id = 847;

      if not found or not s.enabled then
        return jsonb_build_object('status', 'disabled', 'queued', 0);
      end if;
      if s.starts_at is null or s.schema_hash is null or s.mapping_version <> 1 then
        raise exception 'Company source configuration is invalid.' using errcode = '22023';
      end if;

      select decrypted_secret into strict origin from vault.decrypted_secrets where name = 'baserow_worker_origin';
      select decrypted_secret into strict secret from vault.decrypted_secrets where name = 'baserow_cron_secret';
      if origin is distinct from %L or secret is null
        or length(secret) < 32 or secret ~ '[[:space:]]' then
        raise exception 'Company worker dispatch configuration is invalid.' using errcode = '22023';
      end if;

      foreach target_worker in array array['baserow-enrichment', 'baserow-profiles'] loop
        if target_worker = 'baserow-profiles' and not s.profiles_enabled then
          continue;
        end if;

        -- Run lightweight reconciliation inside Postgres first, then only hit Vercel if jobs exist.
        if target_worker = 'baserow-enrichment' then
          perform public.reconcile_crm_baserow_jobs(s.org_id, s.id, 5);
          select exists (
            select 1 from public.crm_baserow_jobs
            where org_id = s.org_id and source_id = s.id and kind in ('match', 'refresh')
              and ((status in ('pending', 'retry') and next_attempt_at <= now())
                   or (status = 'processing' and lease_until <= now()))
          ) into has_work;
        else
          perform public.reconcile_crm_company_profiles(s.org_id, s.id);
          select exists (
            select 1 from public.crm_baserow_jobs
            where org_id = s.org_id and source_id = s.id and kind = 'profile'
              and ((status in ('pending', 'retry') and next_attempt_at <= now())
                   or (status = 'processing' and lease_until <= now()))
          ) into has_work;
        end if;

        if not has_work then
          continue;
        end if;

        if exists (
          select 1 from public.crm_baserow_dispatches d
          where d.worker = target_worker
            and d.dispatched_at > clock_timestamp() - interval '90 seconds'
            and not exists (select 1 from net._http_response r where r.id = d.request_id)
        ) then
          continue;
        end if;

        dispatch_id := net.http_post(
          url := origin || '/api/cron/' || target_worker,
          headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || secret),
          body := '{}'::jsonb,
          timeout_milliseconds := 55000
        );
        insert into public.crm_baserow_dispatches(request_id, worker) values (dispatch_id, target_worker);
        queued := queued + 1;
      end loop;

      delete from public.crm_baserow_dispatches where request_id in (
        select d.request_id from public.crm_baserow_dispatches d
        where d.dispatched_at < clock_timestamp() - interval '7 days'
        order by d.dispatched_at limit 1000
      );

      return jsonb_build_object('status', case when queued = 0 then 'idle' else 'queued' end, 'queued', queued);
    exception when no_data_found or too_many_rows then
      raise exception 'Configure exactly one company worker origin and secret in Vault.' using errcode = '22023';
    end;
    $body$;
  $fn$, v_new_origin);

  -- 4) Re-apply strict service_role permissions
  revoke all on function public.dispatch_daily_lifecycle(), public.dispatch_crm_baserow_workers() from public, anon, authenticated;
  grant execute on function public.dispatch_daily_lifecycle(), public.dispatch_crm_baserow_workers() to service_role;

  -- 5) Throttle cron schedules (from every 1 minute to 5m / 10m)
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where jobname = 'robots-helper-daily-lifecycle') then
      perform cron.schedule('robots-helper-daily-lifecycle', '*/5 * * * *', 'select public.dispatch_daily_lifecycle();');
    end if;
    if exists (select 1 from cron.job where jobname = 'robots-helper-baserow') then
      perform cron.schedule('robots-helper-baserow', '*/10 * * * *', 'select public.dispatch_crm_baserow_workers();');
    end if;
    -- Also update any booking-email cron job if one exists pointing at the old URL
    for v_booking_job in
      select jobname, command from cron.job
      where command ilike '%robots-helper-two.vercel.app%'
    loop
      perform cron.schedule(
        v_booking_job.jobname,
        '*/5 * * * *',
        replace(v_booking_job.command, 'https://robots-helper-two.vercel.app', v_new_origin)
      );
    end loop;
  end if;
end;
$$;

commit;

-- Verify the updated schedules:
select jobid, jobname, schedule, active, command from cron.job order by jobid;
