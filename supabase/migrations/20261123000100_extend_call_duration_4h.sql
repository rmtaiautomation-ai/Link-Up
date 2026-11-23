-- Extend default call & meeting live window from 1 hour to 4 hours,
-- and raise Daily room expiry buffer accordingly so participants can join/rejoin
-- throughout long calls (up to 4-5+ hours).

begin;

create or replace function public.meeting_has_live_window(p public.meetings)
returns boolean language sql stable set search_path = public, pg_catalog as $$
  select p.ended_at is null and (
    (p.status = 'ringing' and p.created_at > statement_timestamp() - interval '75 seconds') or
    (p.status in ('active','in_progress') and (
      coalesce(p.ends_at, p.starts_at + interval '4 hours', p.created_at + interval '4 hours') > statement_timestamp()
      or (p.last_activity_at <= statement_timestamp() and p.last_activity_at > statement_timestamp() - interval '120 seconds')
    ))
  ) is true
$$;
revoke all on function public.meeting_has_live_window(public.meetings) from public, anon, authenticated;

create or replace function public.daily_meeting_available(m public.meetings)
returns boolean language sql stable set search_path=public,pg_catalog as $$
  select m.ended_at is null and m.cancelled_at is null and m.meeting_type in ('call','instant','team_meeting','client')
    and (public.meeting_has_live_window(m) or (m.status in ('scheduled','waiting')
      and coalesce(m.ends_at,m.starts_at+interval '4 hours',m.created_at+interval '4 hours')>statement_timestamp())) is true
$$;
revoke all on function public.daily_meeting_available(public.meetings) from public, anon, authenticated;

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
          greatest(coalesce(m.ends_at,m.starts_at+interval '4 hours',m.created_at+interval '4 hours')+interval '2 hours',now()+interval '4 hours')))))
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
revoke all on function public.claim_daily_meeting_room(uuid,uuid,text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.claim_daily_meeting_room(uuid,uuid,text,boolean,boolean) to service_role;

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
    expires_at=case when expires_at<now()+interval '5 minutes' then to_timestamp(floor(extract(epoch from now()+interval '4 hours'))) else expires_at end,
    retry_at=null,error_code=null,attempt_count=attempt_count+1,updated_at=now()
    where meeting_id=r.meeting_id and generation=r.generation returning * into r;
  return to_jsonb(r)||jsonb_build_object('outcome','claimed');
end;
$$;
revoke all on function public.claim_daily_audio_room(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.claim_daily_audio_room(uuid,uuid,text) to service_role;

commit;
