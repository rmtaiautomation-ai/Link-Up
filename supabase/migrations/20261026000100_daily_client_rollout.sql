-- Phase 7: recover assigned client rooms without arbitrary per-booking allowlists.
-- Apply after 20261023000300_daily_internal_rollout.sql. No backfill or scheduler.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
-- Capture the original rollout boundary once. Reapplying SQL must not shift it.
create table if not exists public.daily_client_rollout_boundary (
  singleton boolean primary key default true check(singleton),
  starts_at timestamptz not null default now()
);
alter table public.daily_client_rollout_boundary enable row level security;
revoke all on public.daily_client_rollout_boundary from public,anon,authenticated;
grant select on public.daily_client_rollout_boundary to service_role;
insert into public.daily_client_rollout_boundary(singleton) values(true) on conflict do nothing;

create or replace function public.daily_client_booking_eligible(p_org_id uuid,p_meeting_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_catalog as $$
  select exists(select 1 from public.meetings m
    where m.id=p_meeting_id and m.org_id=p_org_id and m.meeting_type='client'
      and (exists(select 1 from public.daily_meeting_rooms r where r.meeting_id=m.id and r.org_id=m.org_id)
        or m.created_at >= (select starts_at from public.daily_client_rollout_boundary where singleton)))
$$;
revoke all on function public.daily_client_booking_eligible(uuid,uuid) from public,anon,authenticated;
grant execute on function public.daily_client_booking_eligible(uuid,uuid) to service_role;

create or replace function public.list_daily_client_lifecycle_work(p_org_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
begin
  if p_org_id is null then raise exception 'Organization required.' using errcode='22023'; end if;
  return coalesce((select jsonb_agg(work.meeting_id) from (
    select r.meeting_id from public.daily_meeting_rooms r
      join public.meetings m on m.id=r.meeting_id and m.org_id=r.org_id
      where r.org_id=p_org_id and m.meeting_type='client'
        and not exists(select 1 from public.daily_meeting_rooms newer where newer.meeting_id=r.meeting_id and newer.generation>r.generation)
        and ((r.status<>'retired' and (r.status in ('retiring','pending','failed','provisioning') or not public.daily_meeting_available(m)))
          or (public.daily_meeting_available(m) and r.source_hash<>public.daily_meeting_source_hash(m)
            and (r.status<>'retired' or r.updated_at<=now()-interval '1 minute')))
        and (r.lease_until is null or r.lease_until<=now()) and (r.retry_at is null or r.retry_at<=now())
      order by r.updated_at,r.meeting_id limit 3
  ) work),'[]'::jsonb);
end;
$$;
revoke all on function public.list_daily_client_lifecycle_work(uuid) from public,anon,authenticated;
grant execute on function public.list_daily_client_lifecycle_work(uuid) to service_role;
commit;
