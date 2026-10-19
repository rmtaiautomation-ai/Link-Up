-- Module 12 Phase 3. Apply only through an authorized release, before the app.
-- No bulk update of historical meetings. Existing live rooms should be drained
-- before rollout: legacy tabs do not emit the new joined-conference heartbeat.
begin;

alter table public.meetings add column if not exists last_activity_at timestamptz;

create or replace function public.meeting_has_live_window(p public.meetings)
returns boolean language sql stable set search_path = public, pg_catalog as $$
  select p.ended_at is null and (
    (p.status = 'ringing' and p.created_at > statement_timestamp() - interval '45 seconds') or
    (p.status in ('active','in_progress') and (
      coalesce(p.ends_at, p.starts_at + interval '1 hour', p.created_at + interval '1 hour') > statement_timestamp()
      or (p.last_activity_at <= statement_timestamp() and p.last_activity_at > statement_timestamp() - interval '120 seconds')
    ))
  ) is true
$$;
revoke all on function public.meeting_has_live_window(public.meetings) from public, anon, authenticated;

-- Direct clients cannot forge timestamps. Security-definer RPCs use server time.
create or replace function public.guard_meeting_activity_timestamp()
returns trigger language plpgsql set search_path = public, pg_catalog as $$
begin
  if current_user in ('authenticated','anon') and (
    (tg_op='INSERT' and new.last_activity_at is not null) or
    (tg_op='UPDATE' and new.last_activity_at is distinct from old.last_activity_at)) then
    raise exception 'Conference activity must be recorded through the authorized RPC.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists meetings_guard_activity on public.meetings;
create trigger meetings_guard_activity before insert or update of last_activity_at on public.meetings
for each row execute function public.guard_meeting_activity_timestamp();
revoke all on function public.guard_meeting_activity_timestamp() from public, anon, authenticated;

create or replace function public.record_meeting_activity(p_meeting_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_catalog as $$
declare m public.meetings; u uuid := auth.uid();
begin
  select * into m from public.meetings where id = p_meeting_id for update;
  if not found or u is null or not public.is_org_member(m.org_id) then return false; end if;
  if (
    m.host_id = u or m.meeting_type = 'instant'
    or (m.meeting_type = 'call' and exists(select 1 from public.call_signals s
      where s.meeting_id=m.id and u in (s.caller_id,s.callee_id)))
    or (m.meeting_type='client' and public.current_org_role(m.org_id) in ('primary_admin','administrator'))
    or (m.meeting_type in ('team_meeting','client') and exists(select 1 from public.team_members t
      where t.team_id=m.team_id and t.user_id=u and t.removed_at is null))
  ) is not true then return false; end if;
  -- Opening a host room before admission is allowed, but is not conference activity.
  if m.status in ('scheduled','waiting','ringing') and m.ended_at is null then return true; end if;
  if not public.meeting_has_live_window(m) then return false; end if;
  update public.meetings set last_activity_at=statement_timestamp() where id=m.id;
  return true;
end;
$$;
revoke all on function public.record_meeting_activity(uuid) from public, anon;
grant execute on function public.record_meeting_activity(uuid) to authenticated;

-- Called only by the server after checking the booking capability/admission.
create or replace function public.record_guest_meeting_activity(p_booking_uid text)
returns boolean language plpgsql security definer set search_path = public, pg_catalog as $$
declare m public.meetings;
begin
  select * into m from public.meetings where booking_uid=p_booking_uid and meeting_type='client' for update;
  if not found or m.status <> 'in_progress' or not public.meeting_has_live_window(m) then return false; end if;
  update public.meetings set last_activity_at=statement_timestamp() where id=m.id;
  return true;
end;
$$;
revoke all on function public.record_guest_meeting_activity(text) from public, anon, authenticated;
grant execute on function public.record_guest_meeting_activity(text) to service_role;

-- Serialize starts by logical team / instant host. Reconcile only that target's
-- expired abandoned rooms on a write, never as a side effect of listing meetings.
create or replace function public.guard_one_active_team_meeting()
returns trigger language plpgsql security definer set search_path = public, pg_catalog as $$
declare key text;
begin
  if new.status <> 'active' or new.ended_at is not null then return new; end if;
  if new.meeting_type='team_meeting' and new.team_id is not null then key := 'team:' || new.team_id;
  elsif new.meeting_type='instant' and new.host_id is not null then key := 'instant:' || new.host_id;
  else return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('rh-meeting:' || key,0));
  update public.meetings m set status='ended', ended_at=statement_timestamp()
    where m.org_id=new.org_id and m.meeting_type=new.meeting_type and m.id<>new.id
      and ((new.meeting_type='team_meeting' and m.team_id=new.team_id)
        or (new.meeting_type='instant' and m.host_id=new.host_id))
      and m.status='active' and m.ended_at is null and not public.meeting_has_live_window(m);
  if exists(select 1 from public.meetings m where m.org_id=new.org_id and m.id<>new.id
    and m.meeting_type=new.meeting_type and m.status='active' and m.ended_at is null
    and ((new.meeting_type='team_meeting' and m.team_id=new.team_id)
      or (new.meeting_type='instant' and m.host_id=new.host_id))) then
    raise exception 'A meeting is already active for this team or host.' using errcode='23505';
  end if;
  return new;
end;
$$;
drop trigger if exists meetings_one_active_team_guard on public.meetings;
create trigger meetings_one_active_team_guard before insert or update of status, team_id on public.meetings
for each row execute function public.guard_one_active_team_meeting();
revoke all on function public.guard_one_active_team_meeting() from public, anon, authenticated;

-- Answered signals no longer occupy the old callee/ringing index. Guard the
-- unordered caller/callee pair too, including reverse-direction repeated calls.
create or replace function public.guard_one_active_direct_call()
returns trigger language plpgsql security definer set search_path = public, pg_catalog as $$
declare m public.meetings; pair text;
begin
  if new.status not in ('ringing','answered') then return new; end if;
  select * into m from public.meetings where id=new.meeting_id;
  if m.meeting_type <> 'call' then return new; end if;
  if m.status not in ('active','ringing') or m.ended_at is not null then
    raise exception 'This call has already ended.' using errcode='42501';
  end if;
  pair := least(new.caller_id,new.callee_id)::text || ':' || greatest(new.caller_id,new.callee_id)::text;
  perform pg_advisory_xact_lock(hashtextextended('rh-direct-call:' || pair,0));
  update public.meetings prior set status='ended',ended_at=statement_timestamp()
    where prior.id<>m.id and prior.org_id=m.org_id and prior.meeting_type='call'
      and prior.status in ('active','ringing') and prior.ended_at is null
      and not public.meeting_has_live_window(prior)
      and exists(select 1 from public.call_signals s where s.meeting_id=prior.id
        and least(s.caller_id,s.callee_id)=least(new.caller_id,new.callee_id)
        and greatest(s.caller_id,s.callee_id)=greatest(new.caller_id,new.callee_id));
  update public.call_signals s set status='missed',responded_at=statement_timestamp()
    from public.meetings prior where s.meeting_id=prior.id and prior.org_id=m.org_id and prior.status='ended' and s.status='ringing'
      and least(s.caller_id,s.callee_id)=least(new.caller_id,new.callee_id)
      and greatest(s.caller_id,s.callee_id)=greatest(new.caller_id,new.callee_id);
  if exists(select 1 from public.call_signals s join public.meetings prior on prior.id=s.meeting_id
    where s.meeting_id<>new.meeting_id and prior.org_id=m.org_id and prior.meeting_type='call'
      and public.meeting_has_live_window(prior)
      and least(s.caller_id,s.callee_id)=least(new.caller_id,new.callee_id)
      and greatest(s.caller_id,s.callee_id)=greatest(new.caller_id,new.callee_id)) then
    raise exception 'A call is already active between these people.' using errcode='23505';
  end if;
  return new;
end;
$$;
drop trigger if exists call_signals_one_active_pair on public.call_signals;
create trigger call_signals_one_active_pair before insert or update of status on public.call_signals
for each row execute function public.guard_one_active_direct_call();
revoke all on function public.guard_one_active_direct_call() from public, anon, authenticated;

commit;
