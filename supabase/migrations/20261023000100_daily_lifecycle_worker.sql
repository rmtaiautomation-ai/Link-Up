-- Phase 6: additive service-only cleanup discovery. No scheduler is activated.
-- Apply after 20261022000300_daily_audio_tokens.sql.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

create or replace function public.list_daily_lifecycle_work(p_org_id uuid,p_meeting_ids uuid[])
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if p_org_id is null or coalesce(cardinality(p_meeting_ids),0) not between 1 and 20 then
    raise exception 'Invalid cleanup scope.' using errcode='22023';
  end if;
  return coalesce((select jsonb_agg(work.meeting_id) from (
    select r.meeting_id from public.daily_meeting_rooms r
      join public.meetings m on m.id=r.meeting_id and m.org_id=r.org_id
      where r.org_id=p_org_id and r.meeting_id=any(p_meeting_ids) and r.status<>'retired'
        and (r.status='retiring' or not public.daily_meeting_available(m))
        and (r.lease_until is null or r.lease_until<=now())
        and (r.retry_at is null or r.retry_at<=now())
      order by r.updated_at,r.meeting_id limit 3
  ) work),'[]'::jsonb);
end;
$$;

-- Recheck under the same parent lock as activity renewal/provisioning: a scan
-- that raced with a valid heartbeat must not retire an eligible live meeting.
create or replace function public.retire_unavailable_daily_meeting_room(p_org_id uuid,p_meeting_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare m public.meetings;
begin
  select * into m from public.meetings where id=p_meeting_id and org_id=p_org_id for update;
  if not found then raise exception 'Meeting not found.' using errcode='P0002'; end if;
  if public.daily_meeting_available(m) and not exists(select 1 from public.daily_meeting_rooms
    where meeting_id=m.id and org_id=m.org_id and status='retiring') then
    return jsonb_build_object('outcome','available');
  end if;
  return public.begin_daily_meeting_room_retirement(p_org_id,p_meeting_id);
end;
$$;
revoke all on function public.list_daily_lifecycle_work(uuid,uuid[]),
  public.retire_unavailable_daily_meeting_room(uuid,uuid) from public,anon,authenticated;
grant execute on function public.list_daily_lifecycle_work(uuid,uuid[]),
  public.retire_unavailable_daily_meeting_room(uuid,uuid) to service_role;
commit;
