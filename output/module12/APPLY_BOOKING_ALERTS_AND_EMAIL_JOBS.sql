-- Apply only this forward correction to the existing database. No scheduler is activated.
begin;
-- Forward-only rollout. No backfill or email sending is performed by this migration.
alter table public.meetings add column if not exists booking_version bigint not null default 0;

create table if not exists public.booking_email_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  kind text not null check (kind in ('confirmation', 'updated')),
  event_key text not null unique,
  booking_version bigint not null,
  due_at timestamptz not null,
  status text not null default 'pending' check (status in
    ('pending','processing','retry','accepted','delivered','delayed','bounced','complained','failed','skipped','review')),
  attempts integer not null default 0,
  first_attempt_at timestamptz,
  lease_token uuid,
  lease_until timestamptz,
  -- Frozen at the first provider attempt: retries must use identical content/key.
  payload jsonb,
  provider_id text unique,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists booking_email_jobs_due_idx on public.booking_email_jobs(status, due_at);
create index if not exists booking_email_jobs_meeting_idx on public.booking_email_jobs(meeting_id);
alter table public.booking_email_jobs enable row level security;
drop policy if exists booking_email_jobs_admin_read on public.booking_email_jobs;
create policy booking_email_jobs_admin_read on public.booking_email_jobs for select to authenticated
using (public.is_org_member(org_id) and public.current_org_role(org_id) in ('primary_admin','administrator'));
revoke all on public.booking_email_jobs from public, anon, authenticated;
grant select on public.booking_email_jobs to authenticated;
grant all on public.booking_email_jobs to service_role;

create table if not exists public.booking_email_provider_events (
  event_id text primary key,
  provider_id text not null,
  event_type text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index if not exists booking_email_provider_events_provider_idx on public.booking_email_provider_events(provider_id);
alter table public.booking_email_provider_events enable row level security;
revoke all on public.booking_email_provider_events from public, anon, authenticated;
grant all on public.booking_email_provider_events to service_role;

create or replace function public.bump_booking_version()
returns trigger language plpgsql set search_path = public, pg_catalog as $$
begin
  new.booking_version := old.booking_version;
  if old.meeting_type = 'client' and new.meeting_type = 'client' and (
    new.booking_uid is distinct from old.booking_uid or new.starts_at is distinct from old.starts_at or
    new.ends_at is distinct from old.ends_at or
    (new.status = 'cancelled' and old.status is distinct from 'cancelled')
  ) then new.booking_version := old.booking_version + 1; end if;
  return new;
end;
$$;
drop trigger if exists meetings_booking_version on public.meetings;
create trigger meetings_booking_version before update on public.meetings
for each row execute function public.bump_booking_version();

create or replace function public.record_booking_lifecycle()
returns trigger language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  v_client text;
  v_zone text;
  v_title text;
  v_body text;
  v_member record;
  v_due timestamptz;
  v_changed boolean := false;
  v_cancelled boolean := false;
begin
  if new.meeting_type <> 'client' or new.client_id is null or new.booking_uid is null then return new; end if;
  select c.name into v_client from public.clients c where c.id = new.client_id and c.org_id = new.org_id;
  if not found then return new; end if;
  v_zone := coalesce(new.timezone, 'UTC');
  if not exists (select 1 from pg_timezone_names where name = v_zone) then v_zone := 'UTC'; end if;

  if tg_op = 'UPDATE' then
    v_changed := new.booking_uid is distinct from old.booking_uid or new.starts_at is distinct from old.starts_at
      or new.ends_at is distinct from old.ends_at;
    v_cancelled := new.status = 'cancelled' and old.status is distinct from 'cancelled';
    if v_cancelled or (v_changed and new.status in ('scheduled','waiting')) then
      v_title := case when v_cancelled then 'Client meeting cancelled' else 'Client meeting rescheduled' end;
      v_body := case when v_cancelled then
        v_client || ' — Cancelled: ' || coalesce(to_char(new.starts_at at time zone v_zone, 'Mon DD, YYYY HH24:MI'), 'Time not set')
      else v_client || ' — ' || coalesce(to_char(old.starts_at at time zone v_zone, 'Mon DD, YYYY HH24:MI'), 'Time not set')
        || ' → ' || coalesce(to_char(new.starts_at at time zone v_zone, 'Mon DD, YYYY HH24:MI'), 'Time not set') end || ' (' || v_zone || ')';
      for v_member in select distinct user_id from public.org_members
        where org_id = new.org_id and status = 'active' and removed_at is null and role in ('primary_admin','administrator')
      loop
        perform public.create_notification(new.org_id, v_member.user_id, 'client_booking', v_title, v_body,
          null, 'meeting', new.id, 'booking-lifecycle:' || new.id || ':' || new.booking_version,
          jsonb_build_object('event', case when v_cancelled then 'cancelled' else 'rescheduled' end,
            'previousStartsAt', old.starts_at, 'startsAt', new.starts_at, 'timezone', v_zone));
      end loop;
    end if;
  end if;

  if new.status not in ('scheduled','waiting') or new.ended_at is not null or new.starts_at is null or new.starts_at <= now() then
    update public.booking_email_jobs set status = case when payload is null then 'skipped' else 'review' end,
      last_error = case when payload is null then 'Booking is no longer upcoming.' else 'Booking changed after an email attempt. Check provider delivery.' end, updated_at = now()
      where meeting_id = new.id and status in ('pending','retry');
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_due := case when new.starts_at <= now() + interval '5 hours' then now() else now() + interval '5 hours' end;
    insert into public.booking_email_jobs(org_id, meeting_id, kind, event_key, booking_version, due_at)
      values(new.org_id, new.id, 'confirmation', 'booking-confirmation:' || new.id, new.booking_version, v_due)
      on conflict (event_key) do nothing;
  elsif v_changed then
    -- An unattempted confirmation can safely render new content at its original due time.
    update public.booking_email_jobs set booking_version = new.booking_version,
      due_at = case when new.starts_at <= due_at then now() else due_at end, updated_at = now()
      where meeting_id = new.id and kind = 'confirmation' and status = 'pending' and payload is null;
    -- Once a provider attempt may have occurred, retain its immutable payload and
    -- queue a distinct update so the latest guest link can reach the client.
    if not exists (select 1 from public.booking_email_jobs where meeting_id = new.id and kind = 'confirmation'
      and status = 'pending' and payload is null) then
      insert into public.booking_email_jobs(org_id, meeting_id, kind, event_key, booking_version, due_at)
        values(new.org_id, new.id, 'updated', 'booking-updated:' || new.id || ':' || new.booking_version, new.booking_version, now())
        on conflict (event_key) do nothing;
    end if;
    update public.booking_email_jobs set status = case when payload is null then 'skipped' else 'review' end,
      last_error = case when payload is null then 'Superseded by a newer booking update.' else 'Booking changed after an email attempt. Check provider delivery.' end, updated_at = now()
      where meeting_id = new.id and booking_version <> new.booking_version and kind = 'updated' and status in ('pending','retry');
  end if;
  return new;
end;
$$;
drop trigger if exists meetings_booking_lifecycle on public.meetings;
create trigger meetings_booking_lifecycle after insert or update on public.meetings
for each row execute function public.record_booking_lifecycle();
revoke all on function public.bump_booking_version(), public.record_booking_lifecycle() from public, anon, authenticated;

-- These functions are worker-only. Client sessions cannot claim or complete jobs.
create or replace function public.claim_booking_email_jobs(p_created_after timestamptz, p_limit integer default 5, p_org_id uuid default null)
returns setof public.booking_email_jobs language sql security definer set search_path = public, pg_catalog as $$
  update public.booking_email_jobs j set status = 'processing', lease_token = gen_random_uuid(),
    lease_until = now() + interval '2 minutes', attempts = attempts + 1,
    first_attempt_at = coalesce(j.first_attempt_at, now()), updated_at = now()
  where j.id in (
    select q.id from public.booking_email_jobs q where p_created_after is not null and q.created_at >= p_created_after and q.org_id = p_org_id
      and ((q.status in ('pending','retry') and q.due_at <= now()) or (q.status = 'processing' and q.lease_until < now()))
    order by q.due_at, q.id for update skip locked limit greatest(1, least(p_limit, 10))
  ) returning j.*;
$$;

create or replace function public.freeze_booking_email_payload(p_id uuid, p_lease uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_catalog as $$
declare v_payload jsonb;
begin
  update public.booking_email_jobs set payload = coalesce(payload, p_payload), updated_at = now()
    where id = p_id and status = 'processing' and lease_token = p_lease and lease_until > now()
    returning payload into v_payload;
  return v_payload;
end;
$$;

create or replace function public.sync_booking_email_delivery(p_provider_id text)
returns void language sql security definer set search_path = public, pg_catalog as $$
  update public.booking_email_jobs j set status = e.delivery_status, updated_at = now()
  from (
    select case event_type when 'email.complained' then 'complained' when 'email.bounced' then 'bounced'
      when 'email.failed' then 'failed' when 'email.suppressed' then 'failed' when 'email.delivered' then 'delivered'
      when 'email.delivery_delayed' then 'delayed' else 'accepted' end as delivery_status
    from public.booking_email_provider_events where provider_id = p_provider_id
    order by case event_type when 'email.complained' then 6 when 'email.bounced' then 5 when 'email.failed' then 4
      when 'email.suppressed' then 4 when 'email.delivered' then 3 when 'email.delivery_delayed' then 2 else 1 end desc,
      occurred_at desc limit 1
  ) e where j.provider_id = p_provider_id;
$$;

create or replace function public.finish_booking_email_job(p_id uuid, p_lease uuid, p_status text,
  p_provider_id text default null, p_error text default null, p_retry_at timestamptz default null)
returns boolean language plpgsql security definer set search_path = public, pg_catalog as $$
declare v_id uuid;
begin
  if p_status not in ('accepted','retry','failed','skipped','review') then raise exception 'Invalid worker result'; end if;
  if p_status = 'accepted' and p_provider_id is null then raise exception 'Provider id required'; end if;
  update public.booking_email_jobs set status = p_status, provider_id = coalesce(provider_id, p_provider_id),
    last_error = left(p_error, 240), due_at = coalesce(p_retry_at, due_at), lease_token = null, lease_until = null,
    sent_at = case when p_status = 'accepted' then coalesce(sent_at, now()) else sent_at end, updated_at = now()
    where id = p_id and status = 'processing' and lease_token = p_lease returning id into v_id;
  if v_id is null then return false; end if;
  if p_status = 'accepted' then perform public.sync_booking_email_delivery(p_provider_id); end if;
  return true;
end;
$$;

create or replace function public.record_booking_email_provider_event(p_event_id text, p_provider_id text,
  p_event_type text, p_occurred_at timestamptz)
returns void language plpgsql security definer set search_path = public, pg_catalog as $$
begin
  if p_event_type not in ('email.sent','email.delivered','email.delivery_delayed','email.bounced','email.complained','email.failed','email.suppressed') then
    raise exception 'Unsupported email event';
  end if;
  insert into public.booking_email_provider_events(event_id, provider_id, event_type, occurred_at)
    values(p_event_id, p_provider_id, p_event_type, p_occurred_at) on conflict (event_id) do nothing;
  perform public.sync_booking_email_delivery(p_provider_id);
end;
$$;
revoke all on function public.claim_booking_email_jobs(timestamptz, integer, uuid),
  public.freeze_booking_email_payload(uuid, uuid, jsonb), public.sync_booking_email_delivery(text),
  public.finish_booking_email_job(uuid, uuid, text, text, text, timestamptz),
  public.record_booking_email_provider_event(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_booking_email_jobs(timestamptz, integer, uuid),
  public.freeze_booking_email_payload(uuid, uuid, jsonb), public.sync_booking_email_delivery(text),
  public.finish_booking_email_job(uuid, uuid, text, text, text, timestamptz),
  public.record_booking_email_provider_event(text, text, text, timestamptz) to service_role;

commit;
