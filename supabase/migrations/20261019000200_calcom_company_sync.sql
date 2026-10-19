-- Apply only in an approved coordinated release, after the Phase 3 migration.
begin;
alter table public.meetings add column if not exists calcom_last_event_at timestamptz;
alter table public.meetings add column if not exists calcom_last_event_hash text;
alter table public.meetings add column if not exists company_sync_pending boolean not null default false;
alter table public.clients add column if not exists company_booking_event_at timestamptz;
create table if not exists public.calcom_booking_aliases (
  org_id uuid not null references public.organizations(id),
  booking_uid text not null,
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  primary key(org_id,booking_uid)
);
alter table public.calcom_booking_aliases enable row level security;
revoke all on public.calcom_booking_aliases from public,anon,authenticated;
grant all on public.calcom_booking_aliases to service_role;

create or replace function public.guard_calcom_event_metadata()
returns trigger language plpgsql set search_path=public,pg_catalog as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_table_name='clients' then
      if (tg_op='INSERT' and new.company_booking_event_at is not null) or
        (tg_op='UPDATE' and new.company_booking_event_at is distinct from old.company_booking_event_at) then
        raise exception 'Booking event metadata is server-managed.' using errcode='42501';
      end if;
    elsif (tg_op='INSERT' and (new.calcom_last_event_at is not null or new.calcom_last_event_hash is not null or new.company_sync_pending)) or
      (tg_op='UPDATE' and (new.calcom_last_event_at is distinct from old.calcom_last_event_at or new.calcom_last_event_hash is distinct from old.calcom_last_event_hash or new.company_sync_pending is distinct from old.company_sync_pending)) then
      raise exception 'Booking event metadata is server-managed.' using errcode='42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists clients_guard_calcom_metadata on public.clients;
create trigger clients_guard_calcom_metadata before insert or update of company_booking_event_at on public.clients
for each row execute function public.guard_calcom_event_metadata();
drop trigger if exists meetings_guard_calcom_metadata on public.meetings;
create trigger meetings_guard_calcom_metadata before insert or update of calcom_last_event_at,calcom_last_event_hash,company_sync_pending on public.meetings
for each row execute function public.guard_calcom_event_metadata();
revoke all on function public.guard_calcom_event_metadata() from public,anon,authenticated;

-- Also used on BOOKING_CREATED retries, so a delayed older creation cannot
-- overwrite a newer reschedule's company. Only the linked, same-org client.
create or replace function public.sync_calcom_booking_company(
  p_org_id uuid, p_booking_uid text, p_company text, p_event_at timestamptz
) returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; c public.clients;
begin
  if p_company is null then return false; end if;
  if p_event_at is null or length(btrim(p_company)) not between 1 and 300 or p_company ~ '[[:cntrl:]]' then
    raise exception 'Invalid company event.' using errcode='22023';
  end if;
  select * into m from public.meetings where org_id=p_org_id and booking_uid=p_booking_uid and meeting_type='client' for update;
  if not found then raise exception 'Booking not found.' using errcode='P0002'; end if;
  select * into c from public.clients where id=m.client_id and org_id=p_org_id for update;
  if not found then raise exception 'Linked client not found.' using errcode='P0002'; end if;
  if m.company_sync_pending then update public.meetings set company_sync_pending=false where id=m.id; end if;
  if c.company_booking_event_at is not null and p_event_at < c.company_booking_event_at then return false; end if;
  if p_event_at=c.company_booking_event_at then
    if c.company_name=btrim(p_company) then return false; end if;
    raise exception 'Conflicting company events at the same timestamp.' using errcode='40001';
  end if;
  update public.clients set company_name=btrim(p_company),company_booking_event_at=p_event_at where id=c.id and org_id=p_org_id;
  return true;
end;
$$;
revoke all on function public.sync_calcom_booking_company(uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.sync_calcom_booking_company(uuid,text,text,timestamptz) to service_role;

create or replace function public.apply_calcom_booking_change(
  p_org_id uuid, p_event text, p_booking_uid text, p_previous_uid text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_company text,
  p_event_at timestamptz, p_timezone text
) returns jsonb language plpgsql security definer set search_path=public,pg_catalog set timezone='UTC' as $$
declare m public.meetings; fingerprint text; same_booking boolean; company_changed boolean := false;
begin
  if p_event is null or p_event not in ('BOOKING_RESCHEDULED','BOOKING_CANCELLED') or coalesce(btrim(p_booking_uid),'')='' then
    raise exception 'Invalid booking event.' using errcode='22023';
  end if;
  if p_event='BOOKING_RESCHEDULED' and (p_previous_uid is null or p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at) then
    raise exception 'Invalid reschedule.' using errcode='22023';
  end if;
  if p_company is not null and p_event_at is null then
    raise exception 'Company changes require the signed event timestamp.' using errcode='22023';
  end if;
  if p_timezone is not null and not exists(select 1 from pg_timezone_names where name=p_timezone) then
    raise exception 'Invalid timezone.' using errcode='22023';
  end if;
  select * into m from public.meetings where org_id=p_org_id and meeting_type='client'
    and booking_uid=case when p_event='BOOKING_CANCELLED' then p_booking_uid else p_previous_uid end for update;
  if not found and p_event='BOOKING_RESCHEDULED' and p_previous_uid<>p_booking_uid then
    select * into m from public.meetings where org_id=p_org_id and meeting_type='client' and booking_uid=p_booking_uid for update;
  end if;
  if m.id is null then raise exception 'Booking not found.' using errcode='P0002'; end if;
  fingerprint := md5(jsonb_build_array(p_event,p_booking_uid,p_previous_uid,p_starts_at,p_ends_at,p_company,p_timezone)::text);
  if m.calcom_last_event_at is not null then
    if p_event_at is null then raise exception 'Ordered booking event requires a timestamp.' using errcode='40001'; end if;
    if p_event_at<m.calcom_last_event_at then return jsonb_build_object('outcome','stale','meetingId',m.id); end if;
    if p_event_at=m.calcom_last_event_at then
      if fingerprint=m.calcom_last_event_hash then return jsonb_build_object('outcome','duplicate','meetingId',m.id); end if;
      raise exception 'Conflicting booking events at the same timestamp.' using errcode='40001';
    end if;
  end if;
  if p_event='BOOKING_CANCELLED' then
    if m.status='cancelled' then return jsonb_build_object('outcome','duplicate','meetingId',m.id); end if;
    if m.status in ('ended','declined','missed') or m.ended_at is not null then
      raise exception 'Meeting has concluded.' using errcode='40001';
    end if;
    update public.meetings set status='cancelled',cancelled_at=statement_timestamp(),
      calcom_last_event_at=p_event_at,calcom_last_event_hash=fingerprint where id=m.id;
  else
    same_booking := m.booking_uid=p_booking_uid and m.starts_at=p_starts_at and m.ends_at=p_ends_at;
    -- Replaying the cancelled booking never revives it or renames its client.
    if same_booking and m.status='cancelled' then return jsonb_build_object('outcome','duplicate','meetingId',m.id); end if;
    if m.status in ('ended','declined','missed') or m.ended_at is not null then
      raise exception 'Meeting has concluded.' using errcode='40001';
    end if;
    -- A cancelled booking can legitimately reschedule to a new UID/window.
    -- This trusted service-only transaction bypasses the authenticated terminal guard.
    if not same_booking then
      update public.meetings set booking_uid=p_booking_uid,starts_at=p_starts_at,ends_at=p_ends_at,status='scheduled',
        ended_at=null,cancelled_at=null,started_at=null,duration_seconds=null,last_activity_at=null,
        timezone=coalesce(p_timezone,timezone),calcom_last_event_at=p_event_at,calcom_last_event_hash=fingerprint where id=m.id;
      insert into public.calcom_booking_aliases(org_id,booking_uid,meeting_id)
        values(p_org_id,m.booking_uid,m.id),(p_org_id,p_booking_uid,m.id) on conflict do nothing;
      if exists(select 1 from public.calcom_booking_aliases where org_id=p_org_id and booking_uid in (m.booking_uid,p_booking_uid) and meeting_id<>m.id) then
        raise exception 'Booking identity conflict.' using errcode='23505';
      end if;
    elsif p_event_at is not null or p_timezone is not null then
      update public.meetings set timezone=coalesce(p_timezone,timezone),calcom_last_event_at=p_event_at,
        calcom_last_event_hash=fingerprint where id=m.id;
    end if;
    company_changed := public.sync_calcom_booking_company(p_org_id,p_booking_uid,p_company,p_event_at);
    if same_booking and not company_changed then return jsonb_build_object('outcome','duplicate','meetingId',m.id); end if;
  end if;
  return jsonb_build_object('outcome','applied','meetingId',m.id,'clientId',m.client_id,'companyChanged',company_changed);
end;
$$;
revoke all on function public.apply_calcom_booking_change(uuid,text,text,text,timestamptz,timestamptz,text,timestamptz,text) from public,anon,authenticated;
grant execute on function public.apply_calcom_booking_change(uuid,text,text,text,timestamptz,timestamptz,text,timestamptz,text) to service_role;
commit;
