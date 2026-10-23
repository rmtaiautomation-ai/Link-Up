-- Combined Daily plan, Phase 2. Additive backend only; no provider cutover.
-- Apply this file (not the full-schema bundle) after the existing Module 12 SQL.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create table if not exists public.daily_meeting_rooms (
  meeting_id uuid not null references public.meetings(id) on delete restrict,
  org_id uuid not null references public.organizations(id),
  generation integer not null check(generation between 1 and 10),
  provider text not null default 'daily' check(provider='daily'),
  room_name text not null unique,
  domain text not null check(domain ~ '^[a-z0-9][a-z0-9-]*\.daily\.co$'),
  provider_room_id uuid,
  room_url text,
  status text not null default 'pending' check(status in ('pending','provisioning','ready','failed','retiring','retired')),
  source_hash text not null,
  expires_at timestamptz not null,
  lease_id uuid,
  lease_until timestamptz,
  retry_at timestamptz,
  attempt_count integer not null default 0,
  error_code text check(error_code is null or error_code in
    ('database','provider_auth','provider_rate_limit','provider_unavailable','provider_invalid_response','configuration','conflict')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(meeting_id,generation),
  check(room_name='rh-daily-'||replace(meeting_id::text,'-','')||'-'||generation::text),
  check(room_url is null or room_url='https://'||domain||'/'||room_name),
  check(status<>'ready' or (room_url is not null and provider_room_id is not null))
);
create unique index if not exists daily_meeting_rooms_current on public.daily_meeting_rooms(meeting_id) where status<>'retired';
alter table public.daily_meeting_rooms enable row level security;
revoke all on public.daily_meeting_rooms from public,anon,authenticated;
grant all on public.daily_meeting_rooms to service_role;
grant select(meeting_id,org_id,generation,provider,room_name,room_url,status,expires_at,created_at,updated_at)
  on public.daily_meeting_rooms to authenticated;
drop policy if exists daily_meeting_rooms_read on public.daily_meeting_rooms;
create policy daily_meeting_rooms_read on public.daily_meeting_rooms for select to authenticated
  using(public.is_org_member(org_id) and public.can_access_meeting(meeting_id));

create or replace function public.daily_meeting_source_hash(m public.meetings)
returns text language sql stable set search_path=public,pg_catalog set timezone='UTC' as $$
  select md5(jsonb_build_array(m.starts_at,m.ends_at,m.booking_uid,m.booking_version)::text)
$$;
create or replace function public.daily_meeting_available(m public.meetings)
returns boolean language sql stable set search_path=public,pg_catalog as $$
  select m.ended_at is null and m.cancelled_at is null and m.meeting_type in ('call','instant','team_meeting','client')
    and (public.meeting_has_live_window(m) or (m.status in ('scheduled','waiting')
      and coalesce(m.ends_at,m.starts_at+interval '1 hour',m.created_at+interval '1 hour')>statement_timestamp())) is true
$$;

create or replace function public.claim_daily_meeting_room(
  p_org_id uuid,p_meeting_id uuid,p_domain text,p_refresh boolean default false,p_new_generation boolean default false
) returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_meeting_rooms; next_generation integer;
begin
  if p_domain is null or p_domain !~ '^[a-z0-9][a-z0-9-]*\.daily\.co$' then
    raise exception 'Invalid Daily domain.' using errcode='22023';
  end if;
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found then raise exception 'Meeting not found.' using errcode='P0002'; end if;
  if not public.daily_meeting_available(m) then return jsonb_build_object('outcome','unavailable'); end if;
  select * into r from public.daily_meeting_rooms where meeting_id=m.id order by generation desc limit 1 for update;
  if found and r.org_id<>p_org_id then raise exception 'Organization conflict.' using errcode='42501'; end if;
  if not found or (r.status='retired' and p_new_generation) then
    if r.status='retired' and r.updated_at>now()-interval '1 minute' then
      return jsonb_build_object('outcome','backoff');
    end if;
    next_generation:=coalesce(r.generation,0)+1;
    if next_generation>10 then raise exception 'Room generation limit.' using errcode='54000'; end if;
    insert into public.daily_meeting_rooms(meeting_id,org_id,generation,room_name,domain,source_hash,expires_at)
      values(m.id,m.org_id,next_generation,'rh-daily-'||replace(m.id::text,'-','')||'-'||next_generation,
        p_domain,public.daily_meeting_source_hash(m),to_timestamp(floor(extract(epoch from
          greatest(coalesce(m.ends_at,m.starts_at+interval '1 hour',m.created_at+interval '1 hour')+interval '2 hours',now()+interval '1 hour')))))
      returning * into r;
  end if;
  if r.status in ('retiring','retired') then return to_jsonb(r)||jsonb_build_object('outcome',r.status); end if;
  if r.domain<>p_domain or r.source_hash<>public.daily_meeting_source_hash(m) then
    return jsonb_build_object('outcome','changed');
  end if;
  if r.expires_at<=now() then return jsonb_build_object('outcome','unavailable'); end if;
  if r.lease_until>now() then return jsonb_build_object('outcome','busy'); end if;
  if r.status='ready' and not p_refresh then return to_jsonb(r)||jsonb_build_object('outcome','ready'); end if;
  if r.retry_at>now() then return jsonb_build_object('outcome','backoff'); end if;
  update public.daily_meeting_rooms set status='provisioning',lease_id=gen_random_uuid(),
    lease_until=now()+interval '45 seconds',retry_at=null,error_code=null,
    attempt_count=attempt_count+1,updated_at=now()
    where meeting_id=r.meeting_id and generation=r.generation returning * into r;
  return to_jsonb(r)||jsonb_build_object('outcome','claimed');
end;
$$;

create or replace function public.daily_meeting_room_lease_valid(
  p_org_id uuid,p_meeting_id uuid,p_generation integer,p_lease_id uuid
) returns boolean language sql stable security definer set search_path=public,pg_catalog as $$
  select exists(select 1 from public.daily_meeting_rooms r join public.meetings m on m.id=r.meeting_id and m.org_id=r.org_id
    where r.org_id=p_org_id and r.meeting_id=p_meeting_id and r.generation=p_generation and r.lease_id=p_lease_id
      and r.status='provisioning' and r.lease_until>statement_timestamp() and r.expires_at>statement_timestamp()
      and r.source_hash=public.daily_meeting_source_hash(m) and public.daily_meeting_available(m))
$$;

create or replace function public.finish_daily_meeting_room(
  p_org_id uuid,p_meeting_id uuid,p_generation integer,p_lease_id uuid,p_provider_room_id uuid,p_room_url text
) returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_meeting_rooms;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found then raise exception 'Meeting not found.' using errcode='P0002'; end if;
  select * into r from public.daily_meeting_rooms where meeting_id=m.id and org_id=p_org_id and generation=p_generation for update;
  if not found then raise exception 'Room not found.' using errcode='P0002'; end if;
  if r.status<>'provisioning' or r.lease_id is distinct from p_lease_id or r.lease_until<=now()
    or not public.daily_meeting_available(m) or r.source_hash<>public.daily_meeting_source_hash(m) then return false; end if;
  if p_provider_room_id is null or p_room_url is null or p_room_url<>'https://'||r.domain||'/'||r.room_name or r.expires_at<=now() then
    raise exception 'Invalid Daily result.' using errcode='22023';
  end if;
  if r.provider_room_id is not null and r.provider_room_id<>p_provider_room_id then return false; end if;
  update public.daily_meeting_rooms set status='ready',provider_room_id=p_provider_room_id,room_url=p_room_url,
    lease_id=null,lease_until=null,retry_at=now()+interval '5 seconds',error_code=null,updated_at=now()
    where meeting_id=r.meeting_id and generation=r.generation;
  return true;
end;
$$;

create or replace function public.fail_daily_meeting_room(
  p_org_id uuid,p_meeting_id uuid,p_generation integer,p_lease_id uuid,p_error_code text
) returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if p_error_code is null or p_error_code not in ('database','provider_auth','provider_rate_limit',
    'provider_unavailable','provider_invalid_response','configuration','conflict') then
    raise exception 'Invalid failure code.' using errcode='22023';
  end if;
  update public.daily_meeting_rooms set status='failed',error_code=p_error_code,lease_id=null,
    lease_until=null,retry_at=now()+interval '15 seconds',updated_at=now()
    where org_id=p_org_id and meeting_id=p_meeting_id and generation=p_generation and status='provisioning'
      and lease_id=p_lease_id;
  return found;
end;
$$;

create or replace function public.begin_daily_meeting_room_retirement(p_org_id uuid,p_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare r public.daily_meeting_rooms;
begin
  perform 1 from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found then raise exception 'Meeting not found.' using errcode='P0002'; end if;
  select * into r from public.daily_meeting_rooms where meeting_id=p_meeting_id and org_id=p_org_id
    order by generation desc limit 1 for update;
  if not found then return jsonb_build_object('outcome','absent'); end if;
  if r.status='retired' then return to_jsonb(r)||jsonb_build_object('outcome','retired'); end if;
  if r.status<>'retiring' then
    -- Stop new creators immediately; allow in-flight creation's lease + HTTP
    -- reconciliation window to drain before attempting deletion.
    update public.daily_meeting_rooms set status='retiring',
      retry_at=case
        when lease_until is not null then greatest(lease_until,now())+interval '30 seconds'
        -- A timed-out HTTP write may still settle at the provider after the
        -- worker has recorded failure and cleared its lease.
        when status='failed' then greatest(coalesce(retry_at,now()),updated_at+interval '30 seconds',now())
        else now() end,
      updated_at=now() where meeting_id=r.meeting_id and generation=r.generation returning * into r;
  end if;
  if r.retry_at>now() then return jsonb_build_object('outcome','busy'); end if;
  if r.lease_until>now() then return jsonb_build_object('outcome','busy'); end if;
  update public.daily_meeting_rooms set lease_id=gen_random_uuid(),lease_until=now()+interval '45 seconds',updated_at=now()
    where meeting_id=r.meeting_id and generation=r.generation returning * into r;
  return to_jsonb(r)||jsonb_build_object('outcome','delete');
end;
$$;

create or replace function public.finish_daily_meeting_room_retirement(
  p_org_id uuid,p_meeting_id uuid,p_generation integer,p_lease_id uuid,p_deleted boolean
) returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if p_deleted is null then raise exception 'Invalid retirement result.' using errcode='22023'; end if;
  update public.daily_meeting_rooms set status=case when p_deleted then 'retired' else 'retiring' end,
    lease_id=null,lease_until=null,retry_at=case when p_deleted then null else now()+interval '15 seconds' end,
    error_code=case when p_deleted then null else 'provider_unavailable' end,updated_at=now()
    where org_id=p_org_id and meeting_id=p_meeting_id and generation=p_generation and status='retiring'
      and lease_id=p_lease_id and lease_until>now();
  return found;
end;
$$;

revoke all on function public.daily_meeting_source_hash(public.meetings),public.daily_meeting_available(public.meetings),
  public.claim_daily_meeting_room(uuid,uuid,text,boolean,boolean),
  public.finish_daily_meeting_room(uuid,uuid,integer,uuid,uuid,text),
  public.fail_daily_meeting_room(uuid,uuid,integer,uuid,text),
  public.daily_meeting_room_lease_valid(uuid,uuid,integer,uuid),
  public.begin_daily_meeting_room_retirement(uuid,uuid),
  public.finish_daily_meeting_room_retirement(uuid,uuid,integer,uuid,boolean) from public,anon,authenticated;
grant execute on function public.claim_daily_meeting_room(uuid,uuid,text,boolean,boolean),
  public.finish_daily_meeting_room(uuid,uuid,integer,uuid,uuid,text),
  public.fail_daily_meeting_room(uuid,uuid,integer,uuid,text),
  public.daily_meeting_room_lease_valid(uuid,uuid,integer,uuid),
  public.begin_daily_meeting_room_retirement(uuid,uuid),
  public.finish_daily_meeting_room_retirement(uuid,uuid,integer,uuid,boolean) to service_role;
comment on table public.daily_meeting_rooms is 'Daily provider resources. Phase 2 backend; meeting/Jitsi identity unchanged. Retired names are never reused.';
commit;
