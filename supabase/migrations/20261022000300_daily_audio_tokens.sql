-- Phase 3: no JWTs, guest capabilities or API keys are persisted here.
-- Apply after 20261022000200_daily_shared_backend.sql.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create table if not exists public.daily_conference_token_requests (
  meeting_id uuid not null, generation integer not null,
  subject_hash text not null check(subject_hash ~ '^[a-f0-9]{64}$'),
  lease_id uuid, lease_until timestamptz, next_request_at timestamptz not null,
  issued_at timestamptz, expires_at timestamptz,
  primary key(meeting_id,generation,subject_hash),
  foreign key(meeting_id,generation) references public.daily_meeting_rooms(meeting_id,generation) on delete cascade
);
create table if not exists public.daily_conference_rate_windows (
  meeting_id uuid not null, generation integer not null,
  window_started_at timestamptz not null, request_count integer not null check(request_count between 1 and 30),
  primary key(meeting_id,generation),
  foreign key(meeting_id,generation) references public.daily_meeting_rooms(meeting_id,generation) on delete cascade
);
alter table public.daily_conference_token_requests enable row level security;
alter table public.daily_conference_rate_windows enable row level security;
revoke all on public.daily_conference_token_requests, public.daily_conference_rate_windows from public,anon,authenticated;
grant all on public.daily_conference_token_requests, public.daily_conference_rate_windows to service_role;

create or replace function public.read_daily_conference_room(p_org_id uuid,p_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_meeting_rooms;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id;
  if not found or not public.daily_meeting_available(m) then return jsonb_build_object('outcome','unavailable'); end if;
  select * into r from public.daily_meeting_rooms where meeting_id=m.id and org_id=m.org_id order by generation desc limit 1;
  if not found then return jsonb_build_object('outcome','absent'); end if;
  if r.status in ('retiring','retired') or r.source_hash<>public.daily_meeting_source_hash(m) then
    return jsonb_build_object('outcome','unavailable'); end if;
  return to_jsonb(r)||jsonb_build_object('outcome','found');
end;
$$;

create or replace function public.claim_daily_conference_token(
  p_org_id uuid,p_meeting_id uuid,p_generation integer,p_subject_hash text
) returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_meeting_rooms; t public.daily_conference_token_requests;
  w public.daily_conference_rate_windows;
begin
  if p_subject_hash is null or p_subject_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid subject.' using errcode='22023'; end if;
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found then raise exception 'Meeting not found.' using errcode='P0002'; end if;
  select * into r from public.daily_meeting_rooms where meeting_id=m.id and org_id=m.org_id and generation=p_generation for update;
  if not found or r.status in ('retiring','retired') or not public.daily_meeting_available(m)
    or r.source_hash<>public.daily_meeting_source_hash(m) then return jsonb_build_object('outcome','unavailable'); end if;
  if r.status not in ('ready','failed') or r.lease_until>now() then return jsonb_build_object('outcome','busy'); end if;
  select * into t from public.daily_conference_token_requests
    where meeting_id=m.id and generation=r.generation and subject_hash=p_subject_hash for update;
  if found and (t.next_request_at>now() or t.lease_until>now()) then return jsonb_build_object('outcome','backoff'); end if;
  select * into w from public.daily_conference_rate_windows where meeting_id=m.id and generation=r.generation for update;
  if found and w.window_started_at>now()-interval '1 minute' and w.request_count>=30 then
    return jsonb_build_object('outcome','backoff'); end if;
  insert into public.daily_conference_rate_windows values(m.id,r.generation,now(),1)
    on conflict(meeting_id,generation) do update set
      window_started_at=case when daily_conference_rate_windows.window_started_at<=now()-interval '1 minute' then now() else daily_conference_rate_windows.window_started_at end,
      request_count=case when daily_conference_rate_windows.window_started_at<=now()-interval '1 minute' then 1 else daily_conference_rate_windows.request_count+1 end;
  insert into public.daily_conference_token_requests(meeting_id,generation,subject_hash,lease_id,lease_until,next_request_at)
    values(m.id,r.generation,p_subject_hash,gen_random_uuid(),now()+interval '45 seconds',now()+interval '15 seconds')
    on conflict(meeting_id,generation,subject_hash) do update set lease_id=excluded.lease_id,
      lease_until=excluded.lease_until,next_request_at=excluded.next_request_at returning * into t;
  return jsonb_build_object('outcome','claimed','lease_id',t.lease_id);
end;
$$;

-- Refreshes the exact published provider identity, including an expired join
-- window only while the app's authoritative lifecycle still allows this meeting.
create or replace function public.claim_daily_audio_room(p_org_id uuid,p_meeting_id uuid,p_domain text)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_meeting_rooms;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found then raise exception 'Meeting not found.' using errcode='P0002'; end if;
  if not public.daily_meeting_available(m) then return jsonb_build_object('outcome','unavailable'); end if;
  select * into r from public.daily_meeting_rooms where meeting_id=m.id and org_id=m.org_id order by generation desc limit 1 for update;
  if not found then return jsonb_build_object('outcome','absent'); end if;
  if r.status in ('retiring','retired') or r.source_hash<>public.daily_meeting_source_hash(m) then
    return jsonb_build_object('outcome','unavailable'); end if;
  if p_domain is null or r.domain<>p_domain then raise exception 'Domain conflict.' using errcode='22023'; end if;
  if r.status not in ('ready','failed') or r.lease_until>now() then return jsonb_build_object('outcome','busy'); end if;
  if r.status='failed' and r.retry_at>now() then return jsonb_build_object('outcome','backoff'); end if;
  if r.provider_room_id is null then return jsonb_build_object('outcome','absent'); end if;
  update public.daily_meeting_rooms set status='provisioning',lease_id=gen_random_uuid(),lease_until=now()+interval '45 seconds',
    expires_at=case when expires_at<now()+interval '5 minutes' then to_timestamp(floor(extract(epoch from now()+interval '1 hour'))) else expires_at end,
    retry_at=null,error_code=null,attempt_count=attempt_count+1,updated_at=now()
    where meeting_id=r.meeting_id and generation=r.generation returning * into r;
  return to_jsonb(r)||jsonb_build_object('outcome','claimed');
end;
$$;

create or replace function public.finish_daily_conference_token(
  p_org_id uuid,p_meeting_id uuid,p_generation integer,p_subject_hash text,p_lease_id uuid,p_expires_at timestamptz
) returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_meeting_rooms;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found then return false; end if;
  select * into r from public.daily_meeting_rooms where meeting_id=m.id and org_id=m.org_id and generation=p_generation for update;
  if not found or r.status<>'ready' or not public.daily_meeting_available(m) or r.source_hash<>public.daily_meeting_source_hash(m)
    or p_expires_at is null or p_expires_at<=now()+interval '10 seconds' or p_expires_at>now()+interval '121 seconds'
    or p_expires_at>r.expires_at then return false; end if;
  update public.daily_conference_token_requests set issued_at=now(),expires_at=p_expires_at,lease_id=null,lease_until=null
    where meeting_id=m.id and generation=r.generation and subject_hash=p_subject_hash and lease_id=p_lease_id and lease_until>now();
  return found;
end;
$$;
create or replace function public.release_daily_conference_token(
  p_org_id uuid,p_meeting_id uuid,p_generation integer,p_subject_hash text,p_lease_id uuid
) returns boolean language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  update public.daily_conference_token_requests t set lease_id=null,lease_until=null
    from public.daily_meeting_rooms r where r.meeting_id=t.meeting_id and r.generation=t.generation and r.org_id=p_org_id
      and t.meeting_id=p_meeting_id and t.generation=p_generation and t.subject_hash=p_subject_hash and t.lease_id=p_lease_id;
  return found;
end;
$$;
revoke all on function public.claim_daily_conference_token(uuid,uuid,integer,text),
  public.read_daily_conference_room(uuid,uuid),
  public.claim_daily_audio_room(uuid,uuid,text),
  public.finish_daily_conference_token(uuid,uuid,integer,text,uuid,timestamptz),
  public.release_daily_conference_token(uuid,uuid,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.claim_daily_conference_token(uuid,uuid,integer,text),
  public.read_daily_conference_room(uuid,uuid),
  public.claim_daily_audio_room(uuid,uuid,text),
  public.finish_daily_conference_token(uuid,uuid,integer,text,uuid,timestamptz),
  public.release_daily_conference_token(uuid,uuid,integer,text,uuid) to service_role;
commit;
