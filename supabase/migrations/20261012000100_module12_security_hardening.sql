-- Module 12: apply after Module 9. No existing business records are rewritten.
-- The Module 12 direct database tests must pass after deployment.

create or replace function public.can_access_meeting(p_meeting_id uuid)
returns boolean language sql stable security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from public.meetings m
    where m.id = p_meeting_id and public.is_org_member(m.org_id)
      and (
        m.room_id is null -- legacy dashboard previews do not disclose a room
        or m.host_id = auth.uid()
        or m.meeting_type = 'instant'
        or (m.meeting_type = 'call' and exists (
          select 1 from public.call_signals s
          where s.meeting_id = m.id and auth.uid() in (s.caller_id, s.callee_id)
        ))
        or (m.meeting_type = 'client' and public.current_org_role(m.org_id) in ('primary_admin', 'administrator'))
        or (m.meeting_type in ('team_meeting', 'client') and exists (
          select 1 from public.team_members tm
          where tm.team_id = m.team_id and tm.user_id = auth.uid() and tm.removed_at is null
        ))
      )
  );
$$;

create or replace function public.can_manage_meeting(p_meeting_id uuid)
returns boolean language sql stable security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from public.meetings m
    where m.id = p_meeting_id and public.can_access_meeting(m.id)
      and (m.host_id = auth.uid()
        or (m.meeting_type = 'call' and exists (
          select 1 from public.call_signals s
          where s.meeting_id = m.id and auth.uid() in (s.caller_id, s.callee_id)
        ))
        or (m.meeting_type = 'client' and public.current_org_role(m.org_id) in ('primary_admin', 'administrator', 'team_leader'))
      )
  );
$$;

revoke all on function public.can_access_meeting(uuid), public.can_manage_meeting(uuid) from public, anon;
grant execute on function public.can_access_meeting(uuid), public.can_manage_meeting(uuid) to authenticated;

drop policy if exists meetings_select_same_org on public.meetings;
create policy meetings_select_same_org on public.meetings for select to authenticated
using (public.can_access_meeting(id));

drop policy if exists meetings_update_host_only on public.meetings;
create policy meetings_update_host_only on public.meetings for update to authenticated
using (public.can_manage_meeting(id))
with check (public.is_org_member(org_id));

-- Prevent participants from moving a signal to another room or recipient after creation.
create or replace function public.guard_call_signal_identity()
returns trigger language plpgsql set search_path = public, pg_catalog
as $$
begin
  if new.meeting_id is distinct from old.meeting_id
    or new.caller_id is distinct from old.caller_id
    or new.callee_id is distinct from old.callee_id then
    raise exception 'Call signal participants and meeting are immutable.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists call_signals_guard_identity on public.call_signals;
create trigger call_signals_guard_identity before update on public.call_signals
for each row execute function public.guard_call_signal_identity();

drop policy if exists call_signals_insert_caller on public.call_signals;
create policy call_signals_insert_caller on public.call_signals for insert to authenticated
with check (
  caller_id = auth.uid()
  and exists (
    select 1 from public.meetings m
    join public.org_members recipient on recipient.org_id = m.org_id
    where m.id = meeting_id and m.host_id = auth.uid()
      and public.is_org_member(m.org_id)
      and recipient.user_id = callee_id and recipient.status = 'active' and recipient.removed_at is null
  )
);

-- Invitation links are capabilities, not a publicly enumerable table.
drop policy if exists invitations_select_anon on public.invitations;
revoke select on public.invitations from anon;
drop policy if exists invitations_select_recipient on public.invitations;
create policy invitations_select_recipient on public.invitations for select to authenticated
using (lower(email) = lower(auth.jwt()->>'email'));

create or replace function public.accept_invitation(p_token text)
returns void language plpgsql security definer set search_path = public, pg_catalog
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_inv public.invitations%rowtype;
  v_member public.org_members%rowtype;
begin
  if v_user is null then raise exception 'Not signed in.' using errcode = '42501'; end if;
  select email into v_email from auth.users where id = v_user and email_confirmed_at is not null;
  select * into v_inv from public.invitations where token = p_token for update;
  if not found or v_email is null or lower(v_email) <> lower(v_inv.email) then
    raise exception 'Invalid invitation for this account.' using errcode = '42501';
  end if;
  if v_inv.revoked_at is not null or v_inv.accepted_at is not null or v_inv.expires_at <= now() then
    raise exception 'Invitation is no longer available.' using errcode = '42501';
  end if;
  if v_inv.role = 'primary_admin' then
    raise exception 'Primary Admin transfer requires the protected transfer workflow.' using errcode = '42501';
  end if;
  if v_inv.team_id is not null and not exists (
    select 1 from public.teams where id = v_inv.team_id and org_id = v_inv.org_id and archived_at is null
  ) then raise exception 'Invitation team is unavailable.' using errcode = '42501'; end if;

  select * into v_member from public.org_members where org_id = v_inv.org_id and user_id = v_user for update;
  if found then
    if v_member.removed_at is not null or v_member.status <> 'active' then
      raise exception 'An administrator must restore this membership.' using errcode = '42501';
    end if;
  else
    insert into public.org_members (org_id, user_id, role, status)
    values (v_inv.org_id, v_user, v_inv.role, 'active');
  end if;
  if v_inv.team_id is not null then
    insert into public.team_members (team_id, user_id, team_role)
    values (v_inv.team_id, v_user, 'member') on conflict (team_id, user_id) do nothing;
  end if;
  update public.invitations set accepted_at = now() where id = v_inv.id;
  -- An invited Administrator may still need to enroll MFA after accepting. This
  -- scoped event is written by this transaction, without granting an audit write API.
  insert into public.audit_log (org_id, actor_user_id, action, target_type, target_id, metadata)
  values (v_inv.org_id, v_user, 'invitation.accepted', 'invitation', v_inv.id, '{}'::jsonb);
end;
$$;
revoke all on function public.accept_invitation(text) from public, anon;
grant execute on function public.accept_invitation(text) to authenticated;

-- Meet the backend boundary even for direct requests that bypass the app actions.
create or replace function public.guard_meeting_identity()
returns trigger language plpgsql set search_path = public, pg_catalog
as $$
begin
  if auth.uid() is null then return new; end if; -- trusted service / migration callers
  if new.org_id is distinct from old.org_id or new.room_id is distinct from old.room_id
    or new.host_id is distinct from old.host_id or new.meeting_type is distinct from old.meeting_type then
    raise exception 'Meeting identity is immutable.' using errcode = '42501';
  end if;
  if new.team_id is distinct from old.team_id then
    if new.meeting_type <> 'client' or public.current_org_role(new.org_id) not in ('primary_admin', 'administrator') then
      raise exception 'Only administrators may reassign client meetings.' using errcode = '42501';
    end if;
    if new.team_id is not null and not exists (
      select 1 from public.teams where id = new.team_id and org_id = new.org_id and archived_at is null
    ) then raise exception 'Invalid team assignment.' using errcode = '42501'; end if;
  end if;
  if old.status in ('ended', 'cancelled', 'declined', 'missed') and new.status is distinct from old.status then
    raise exception 'This meeting has already ended.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists meetings_guard_identity on public.meetings;
create trigger meetings_guard_identity before update on public.meetings
for each row execute function public.guard_meeting_identity();

-- These are implementation helpers, not callable database APIs.
revoke all on function public.guard_call_signal_identity(), public.guard_meeting_identity() from public, anon, authenticated;

-- Serialize concurrent starts without deleting or consolidating existing meetings.
create or replace function public.guard_one_active_team_meeting()
returns trigger language plpgsql security definer set search_path = public, pg_catalog
as $$
begin
  if new.meeting_type = 'team_meeting' and new.team_id is not null
    and new.status = 'active' and new.ended_at is null then
    perform pg_advisory_xact_lock(hashtextextended('rh-team-meeting:' || new.team_id::text, 0));
    if exists (
      select 1 from public.meetings m
      where m.team_id = new.team_id and m.org_id = new.org_id and m.meeting_type = 'team_meeting'
        and m.status = 'active' and m.ended_at is null and m.id <> new.id
    ) then raise exception 'A meeting is already active for this team.' using errcode = '23505'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists meetings_one_active_team_guard on public.meetings;
create trigger meetings_one_active_team_guard before insert or update of status, team_id on public.meetings
for each row execute function public.guard_one_active_team_meeting();
revoke all on function public.guard_one_active_team_meeting() from public, anon, authenticated;
