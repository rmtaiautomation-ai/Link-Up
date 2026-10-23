-- Daily Phase 2: sidecar room provisioning for one explicitly selected booking.
-- Apply this additive migration only; existing appointments and Jitsi IDs stay intact.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create table if not exists public.daily_booking_poc_rooms (
  meeting_id uuid primary key references public.meetings(id) on delete cascade,
  org_id uuid not null references public.organizations(id),
  room_name text not null unique,
  domain text not null check (domain ~ '^[a-z0-9][a-z0-9-]*\.daily\.co$'),
  room_url text,
  status text not null default 'pending' check (status in ('pending','ready','failed')),
  expires_at timestamptz not null,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (room_name = 'rh-poc-' || replace(meeting_id::text,'-','')),
  check (room_url is null or room_url = 'https://' || domain || '/' || room_name),
  check (status <> 'ready' or room_url is not null)
);
alter table public.daily_booking_poc_rooms enable row level security;
revoke all on public.daily_booking_poc_rooms from public,anon,authenticated;
grant all on public.daily_booking_poc_rooms to service_role;

create or replace function public.prepare_daily_booking_poc(
  p_org_id uuid,p_meeting_id uuid,p_booking_uid text,p_domain text
) returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_booking_poc_rooms;
begin
  if p_domain is null or p_domain !~ '^[a-z0-9][a-z0-9-]*\.daily\.co$' then
    raise exception 'Invalid Daily domain.' using errcode='22023';
  end if;
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id
    and booking_uid=p_booking_uid and meeting_type='client' for update;
  if not found then raise exception 'Booking not found.' using errcode='P0002'; end if;
  if m.status not in ('scheduled','waiting','in_progress') or m.ended_at is not null
    or m.cancelled_at is not null or m.ends_at is null or m.ends_at + interval '2 hours' <= now() then
    return jsonb_build_object('outcome','unavailable');
  end if;
  -- Reservation commits BEFORE the HTTP request. Retries and concurrent workers
  -- always recover this same provider identity, including after lost responses.
  insert into public.daily_booking_poc_rooms(meeting_id,org_id,room_name,domain,expires_at)
    values(m.id,m.org_id,'rh-poc-'||replace(m.id::text,'-',''),p_domain,
      to_timestamp(floor(extract(epoch from m.ends_at + interval '2 hours'))))
    on conflict(meeting_id) do nothing;
  select * into r from public.daily_booking_poc_rooms where meeting_id=m.id for update;
  if r.org_id<>p_org_id or r.domain<>p_domain then
    raise exception 'Daily reservation identity conflict.' using errcode='40001';
  end if;
  if r.expires_at <= now() then return jsonb_build_object('outcome','unavailable'); end if;
  return jsonb_build_object('outcome','reserved','status',r.status,'roomName',r.room_name,
    'roomUrl',r.room_url,'domain',r.domain,'expiresAt',floor(extract(epoch from r.expires_at)));
end;
$$;

create or replace function public.complete_daily_booking_poc(
  p_org_id uuid,p_meeting_id uuid,p_booking_uid text,p_room_url text
) returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_booking_poc_rooms;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id
    and booking_uid=p_booking_uid and meeting_type='client' for update;
  if not found then raise exception 'Booking not found.' using errcode='P0002'; end if;
  if m.status not in ('scheduled','waiting','in_progress') or m.ended_at is not null or m.cancelled_at is not null then
    raise exception 'Booking is no longer available.' using errcode='40001';
  end if;
  select * into r from public.daily_booking_poc_rooms where meeting_id=m.id and org_id=p_org_id for update;
  if not found then raise exception 'Daily reservation not found.' using errcode='P0002'; end if;
  if p_room_url is null or p_room_url <> 'https://' || r.domain || '/' || r.room_name or r.expires_at <= now() then
    raise exception 'Invalid Daily completion.' using errcode='22023';
  end if;
  update public.daily_booking_poc_rooms set status='ready',room_url=p_room_url,error_code=null,updated_at=now()
    where meeting_id=m.id and org_id=p_org_id;
  return true;
end;
$$;

create or replace function public.fail_daily_booking_poc(
  p_org_id uuid,p_meeting_id uuid,p_booking_uid text,p_error_code text
) returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if p_error_code is null or p_error_code not in ('configuration','database','provider_auth',
    'provider_rate_limit','provider_unavailable','provider_invalid_response') then
    raise exception 'Invalid Daily failure code.' using errcode='22023';
  end if;
  update public.daily_booking_poc_rooms r set status='failed',error_code=p_error_code,updated_at=now()
    where r.meeting_id=p_meeting_id and r.org_id=p_org_id and r.status<>'ready'
      and exists(select 1 from public.meetings m where m.id=r.meeting_id and m.org_id=p_org_id and m.booking_uid=p_booking_uid);
  return found;
end;
$$;

revoke all on function public.prepare_daily_booking_poc(uuid,uuid,text,text),
  public.complete_daily_booking_poc(uuid,uuid,text,text),public.fail_daily_booking_poc(uuid,uuid,text,text)
  from public,anon,authenticated;
grant execute on function public.prepare_daily_booking_poc(uuid,uuid,text,text),
  public.complete_daily_booking_poc(uuid,uuid,text,text),public.fail_daily_booking_poc(uuid,uuid,text,text)
  to service_role;
commit;
