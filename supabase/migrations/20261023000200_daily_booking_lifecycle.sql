-- Phase 7: service-only current-state reconciliation, after Phase 6 SQL.
-- No business-data rewrite, scheduler activation or provider calls.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function public.read_daily_lifecycle_state(p_org_id uuid,p_meeting_id uuid,p_booking_selector text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_meeting_rooms;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id;
  if not found then raise exception 'Meeting not found.' using errcode='P0002'; end if;
  if p_booking_selector is not null and (m.meeting_type<>'client' or not (
    coalesce(m.booking_uid=p_booking_selector,false) or exists(select 1 from public.calcom_booking_aliases a
      where a.org_id=m.org_id and a.meeting_id=m.id and a.booking_uid=p_booking_selector))) then
    return jsonb_build_object('outcome','unselected');
  end if;
  select * into r from public.daily_meeting_rooms where meeting_id=m.id and org_id=m.org_id order by generation desc limit 1;
  return jsonb_build_object('outcome','selected','available',public.daily_meeting_available(m),
    'roomStatus',r.status,'sourceMatches',r.source_hash=public.daily_meeting_source_hash(m));
end;
$$;

-- Includes interrupted provisioning and source changes, always one latest
-- generation per exact meeting. Retired matching identities are never recreated.
create or replace function public.list_daily_lifecycle_work(p_org_id uuid,p_meeting_ids uuid[])
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if p_org_id is null or coalesce(cardinality(p_meeting_ids),0) not between 1 and 20 then
    raise exception 'Invalid cleanup scope.' using errcode='22023';
  end if;
  return coalesce((select jsonb_agg(work.meeting_id) from (
    select m.id meeting_id from public.meetings m
      left join lateral (select * from public.daily_meeting_rooms saved where saved.meeting_id=m.id and saved.org_id=m.org_id
        order by generation desc limit 1) r on true
      where m.org_id=p_org_id and m.id=any(p_meeting_ids)
        and ((r.meeting_id is null and public.daily_meeting_available(m))
          or (r.status<>'retired' and (r.status in ('retiring','pending','failed','provisioning') or not public.daily_meeting_available(m)))
          or (public.daily_meeting_available(m) and r.source_hash<>public.daily_meeting_source_hash(m)
            and (r.status<>'retired' or r.updated_at<=now()-interval '1 minute')))
        and (r.lease_until is null or r.lease_until<=now()) and (r.retry_at is null or r.retry_at<=now())
      order by coalesce(r.updated_at,m.created_at),m.id limit 3
  ) work),'[]'::jsonb);
end;
$$;

-- A source change invalidates old access even if the new schedule is eligible.
create or replace function public.retire_unavailable_daily_meeting_room(p_org_id uuid,p_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings; r public.daily_meeting_rooms;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found then raise exception 'Meeting not found.' using errcode='P0002'; end if;
  select * into r from public.daily_meeting_rooms where meeting_id=m.id and org_id=m.org_id order by generation desc limit 1 for update;
  if public.daily_meeting_available(m) and (r.meeting_id is null or
    (r.source_hash=public.daily_meeting_source_hash(m) and r.status<>'retiring')) then
    return jsonb_build_object('outcome','available');
  end if;
  return public.begin_daily_meeting_room_retirement(p_org_id,p_meeting_id);
end;
$$;

-- Resolve the original bounded POC selector through trusted UID history; never
-- accept an arbitrary browser-provided booking selector or expose these aliases.
create or replace function public.resolve_daily_booking_selection(p_org_id uuid,p_booking_selector text)
returns jsonb language sql stable security definer set search_path=public,pg_catalog as $$
  select coalesce(jsonb_agg(s.id),'[]'::jsonb) from (
    select m.id from public.meetings m where m.org_id=p_org_id and m.meeting_type='client'
      and (m.booking_uid=p_booking_selector or exists(select 1 from public.calcom_booking_aliases a
        where a.org_id=m.org_id and a.meeting_id=m.id and a.booking_uid=p_booking_selector)) limit 1
  ) s
$$;
revoke all on function public.read_daily_lifecycle_state(uuid,uuid,text),
  public.resolve_daily_booking_selection(uuid,text),public.list_daily_lifecycle_work(uuid,uuid[]),
  public.retire_unavailable_daily_meeting_room(uuid,uuid) from public,anon,authenticated;
grant execute on function public.read_daily_lifecycle_state(uuid,uuid,text),
  public.resolve_daily_booking_selection(uuid,text),public.list_daily_lifecycle_work(uuid,uuid[]),
  public.retire_unavailable_daily_meeting_room(uuid,uuid) to service_role;
commit;
