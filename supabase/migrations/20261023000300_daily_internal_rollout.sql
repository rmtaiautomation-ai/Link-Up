-- Normal internal Daily rollout: durable cleanup without per-meeting allowlists.
-- Apply after Phase 7 SQL. No data rewrite or scheduler activation.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
create or replace function public.list_daily_internal_lifecycle_work(p_org_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if p_org_id is null then raise exception 'Organization required.' using errcode='22023'; end if;
  return coalesce((select jsonb_agg(work.meeting_id) from (
    select r.meeting_id from public.daily_meeting_rooms r
    join public.meetings m on m.id=r.meeting_id and m.org_id=r.org_id
    where r.org_id=p_org_id and m.meeting_type in ('call','instant','team_meeting')
      and not exists(select 1 from public.daily_meeting_rooms newer where newer.meeting_id=r.meeting_id and newer.generation>r.generation)
      and ((r.status<>'retired' and (r.status in ('retiring','pending','failed','provisioning') or not public.daily_meeting_available(m)))
        or (public.daily_meeting_available(m) and r.source_hash<>public.daily_meeting_source_hash(m)
          and (r.status<>'retired' or r.updated_at<=now()-interval '1 minute')))
      and (r.lease_until is null or r.lease_until<=now()) and (r.retry_at is null or r.retry_at<=now())
    order by r.updated_at,r.meeting_id limit 3
  ) work),'[]'::jsonb);
end;
$$;
revoke all on function public.list_daily_internal_lifecycle_work(uuid) from public,anon,authenticated;
grant execute on function public.list_daily_internal_lifecycle_work(uuid) to service_role;
commit;
