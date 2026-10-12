-- Module 12 rollout: use only after the schema audit confirms the three Module 9 tables are absent.
-- Do not reapply the complete database schema to an existing project.
-- This transaction installs Module 9 and immediately removes its unsafe anonymous invitation policy.
-- Then rerun module12-schema-audit.mjs and tests/policy/module12-database.test.ts.
begin;

-- SOURCE: supabase/migrations/20260928000100_module9_settings_and_invitations.sql
-- Robots Helper — Module 9
-- Administration, Settings & Invitations

-- ---------------------------------------------------------------------------
-- 1. user_preferences table
-- ---------------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id                   uuid primary key references public.profiles (id) on delete cascade,
  theme                     text not null default 'system' check (theme in ('light', 'dark', 'system')),
  notify_messages           boolean not null default true,
  notify_meetings           boolean not null default true,
  notify_client_bookings    boolean not null default true,
  notify_follow_ups         boolean not null default true,
  meeting_reminder_timing   int not null default 35, -- 30 minutes + 5 minutes
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

create policy user_preferences_select_own on public.user_preferences
  for select to authenticated using (user_id = auth.uid());

create policy user_preferences_update_own on public.user_preferences
  for update to authenticated using (user_id = auth.uid());

create policy user_preferences_insert_own on public.user_preferences
  for insert to authenticated with check (user_id = auth.uid());

grant select, insert, update on public.user_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- 2. New Permissions
-- ---------------------------------------------------------------------------
insert into public.permissions (key, description, hidden) values
  ('teams.manage_clients', 'Manage team clients', false),
  ('teams.manage_follow_ups', 'Manage team follow-ups', false),
  ('integrations.manage', 'Manage organization integrations', false)
on conflict (key) do update
  set description = excluded.description,
      hidden      = excluded.hidden;

insert into public.role_permissions (role, permission_key) values
  ('primary_admin', 'teams.manage_clients'),
  ('primary_admin', 'teams.manage_follow_ups'),
  ('primary_admin', 'integrations.manage'),
  ('administrator', 'teams.manage_clients'),
  ('administrator', 'teams.manage_follow_ups'),
  ('administrator', 'integrations.manage')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 3. invitations table
-- ---------------------------------------------------------------------------
create table if not exists public.invitations (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  email        text not null,
  token        text not null unique,
  role         public.org_role not null default 'team_member',
  team_id      uuid references public.teams (id) on delete set null,
  created_by   uuid not null references public.profiles (id),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  accepted_at  timestamptz
);

create index if not exists invitations_org_idx on public.invitations (org_id);
create index if not exists invitations_token_idx on public.invitations (token);

alter table public.invitations enable row level security;

-- Admin can see all invitations for their org
create policy invitations_select_admin on public.invitations
  for select to authenticated
  using (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

-- Admin can insert invitations
create policy invitations_insert_admin on public.invitations
  for insert to authenticated
  with check (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

-- Admin can update invitations (e.g. revoke)
create policy invitations_update_admin on public.invitations
  for update to authenticated
  using (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

grant select, insert, update on public.invitations to authenticated;

-- Allow anonymous users to read an invitation by token so they can accept it
create policy invitations_select_anon on public.invitations
  for select to anon
  using (revoked_at is null and expires_at > now() and accepted_at is null);

grant select on public.invitations to anon;

-- ---------------------------------------------------------------------------
-- 4. org_integrations table (for connection status only)
-- ---------------------------------------------------------------------------
create table if not exists public.org_integrations (
  org_id       uuid not null references public.organizations (id) on delete cascade,
  provider     text not null, -- 'google_auth', 'cal_com', 'jitsi', 'google_drive'
  is_connected boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (org_id, provider)
);

alter table public.org_integrations enable row level security;

create policy org_integrations_select on public.org_integrations
  for select to authenticated
  using (public.is_org_member(org_id));

-- Only admins can update
create policy org_integrations_update_admin on public.org_integrations
  for update to authenticated
  using (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

create policy org_integrations_insert_admin on public.org_integrations
  for insert to authenticated
  with check (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

grant select, insert, update on public.org_integrations to authenticated;


-- SOURCE: supabase/migrations/20261012000100_module12_security_hardening.sql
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


-- SOURCE: supabase/migrations/20261012000200_module12_database_mfa.sql
-- Module 12 database MFA: UI redirects alone do not protect direct REST/RPC requests.
-- https://supabase.com/docs/guides/auth/auth-mfa#enforce-rules-for-mfa-logins
-- Apply after the Module 12 security migration. No account records are rewritten.

create or replace function public.session_mfa_satisfied()
returns boolean language sql stable security definer set search_path = public, pg_catalog
as $$
  select coalesce((auth.jwt()->>'aal') = 'aal2', false) or (
    not exists (
      select 1 from public.org_members m where m.user_id = auth.uid()
        and m.status = 'active' and m.removed_at is null
        and m.role in ('primary_admin', 'administrator')
    ) and not exists (
      select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'
    )
  );
$$;
revoke all on function public.session_mfa_satisfied() from public, anon;
grant execute on function public.session_mfa_satisfied() to authenticated;

-- Existing permissive policies remain in place; this extra condition cannot grant access.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('org_members', 'profiles')
  loop
    execute format('drop policy if exists module12_mfa_required on public.%I', r.relname);
    execute format('create policy module12_mfa_required on public.%I as restrictive for all to authenticated using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()))', r.relname);
  end loop;
end;
$$;

-- Allow only the caller's own active membership/profile metadata for the enrollment gate.
drop policy if exists org_members_mfa_setup_own on public.org_members;
create policy org_members_mfa_setup_own on public.org_members for select to authenticated
using (user_id = auth.uid() and status = 'active' and removed_at is null);
drop policy if exists module12_mfa_select on public.org_members;
create policy module12_mfa_select on public.org_members as restrictive for select to authenticated
using (user_id = auth.uid() or (select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_insert on public.org_members;
create policy module12_mfa_insert on public.org_members as restrictive for insert to authenticated
with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_update on public.org_members;
create policy module12_mfa_update on public.org_members as restrictive for update to authenticated
using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_delete on public.org_members;
create policy module12_mfa_delete on public.org_members as restrictive for delete to authenticated
using ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_select on public.profiles;
create policy module12_mfa_select on public.profiles as restrictive for select to authenticated
using (id = auth.uid() or (select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_insert on public.profiles;
create policy module12_mfa_insert on public.profiles as restrictive for insert to authenticated
with check ((select public.session_mfa_satisfied()));
drop policy if exists module12_mfa_update on public.profiles;
create policy module12_mfa_update on public.profiles as restrictive for update to authenticated
using ((select public.session_mfa_satisfied())) with check ((select public.session_mfa_satisfied()));

create or replace function public.mark_mfa_enrolled()
returns void language plpgsql security definer set search_path = public, pg_catalog
as $$
begin
  if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Verify a second factor first.' using errcode = '42501';
  end if;
  update public.org_members set mfa_enrolled_at = now()
  where user_id = auth.uid() and status = 'active' and removed_at is null and mfa_enrolled_at is null;
end;
$$;
revoke all on function public.mark_mfa_enrolled() from public, anon;
grant execute on function public.mark_mfa_enrolled() to authenticated;

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
      and public.session_mfa_satisfied()
  );
$$;

create or replace function public.current_org_role(p_org_id uuid)
returns public.org_role
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select m.role
  from public.org_members m
  where m.org_id = p_org_id
    and m.user_id = auth.uid()
    and m.status = 'active'
    and m.removed_at is null
      and public.session_mfa_satisfied()
  limit 1;
$$;

create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select m.org_id
  from public.org_members m
  where m.user_id = auth.uid()
    and m.status = 'active'
    and m.removed_at is null
      and public.session_mfa_satisfied()
  order by m.joined_at
  limit 1;
$$;

create or replace function public.has_permission(p_org_id uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  with me as (
    select m.id, m.role
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
      and public.session_mfa_satisfied()
    limit 1
  ),
  override as (
    select mp.granted
    from public.member_permissions mp
    join me on me.id = mp.org_member_id
    where mp.permission_key = p_key
    limit 1
  ),
  role_default as (
    select true as granted
    from public.role_permissions rp
    join me on rp.role = me.role
    where rp.permission_key = p_key
    limit 1
  )
  select coalesce(
    (select granted from override),
    (select granted from role_default),
    false
  );
$$;

create or replace function public.current_permissions(p_org_id uuid)
returns setof text
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  with me as (
    select m.id, m.role
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
      and public.session_mfa_satisfied()
    limit 1
  ),
  role_defaults as (
    select rp.permission_key
    from public.role_permissions rp
    join me on rp.role = me.role
  ),
  overrides as (
    select mp.permission_key, mp.granted
    from public.member_permissions mp
    join me on me.id = mp.org_member_id
  )
  select p.key
  from public.permissions p
  where coalesce(
    (select o.granted from overrides o where o.permission_key = p.key),
    (select true from role_defaults d where d.permission_key = p.key),
    false
  );
$$;

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select public.session_mfa_satisfied() and (exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = p_conversation_id
        and cp.user_id = auth.uid()
    )
    or exists (
      select 1
      from public.conversations c
      join public.team_members tm on tm.team_id = c.team_id
      where c.id = p_conversation_id
        and c.kind = 'team'
        and tm.user_id = auth.uid()
        and tm.removed_at is null
        and public.is_org_member(c.org_id)
    ));
$$;

create or replace function public.transfer_primary_admin(p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_actor    uuid := auth.uid();
  v_org_id   uuid;
  v_target   public.org_members%rowtype;
begin
  if not public.session_mfa_satisfied() then
    raise exception 'Complete MFA before transferring Primary Admin.' using errcode = '42501';
  end if;
  if v_actor is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  -- The caller must be a sitting, active Primary Admin.
  select m.org_id into v_org_id
  from public.org_members m
  where m.user_id = v_actor
    and m.role = 'primary_admin'
    and m.status = 'active'
    and m.removed_at is null
  limit 1;

  if v_org_id is null then
    raise exception 'Only the sitting Primary Admin may transfer control.' using errcode = '42501';
  end if;

  if p_target_user_id = v_actor then
    raise exception 'You already hold the Primary Admin role.' using errcode = '22023';
  end if;

  -- The recipient must already be an active member of the same organization.
  select * into v_target
  from public.org_members
  where org_id = v_org_id
    and user_id = p_target_user_id
    and status = 'active'
    and removed_at is null;

  if v_target.id is null then
    raise exception 'The intended recipient is not an active member of this organization.'
      using errcode = '22023';
  end if;

  -- Lift the guard for this transaction only.
  perform set_config('rh.allow_primary_admin_change', 'on', true);

  -- Demote first: the partial unique index permits only one Primary Admin at a time.
  update public.org_members
  set role = 'administrator'
  where org_id = v_org_id and user_id = v_actor;

  update public.org_members
  set role = 'primary_admin'
  where id = v_target.id;

  perform public.log_audit(
    v_org_id,
    'primary_admin.transferred',
    'org_member',
    v_target.id,
    jsonb_build_object('from_user_id', v_actor, 'to_user_id', p_target_user_id)
  );

  perform set_config('rh.allow_primary_admin_change', 'off', true);
end;
$$;


-- SOURCE: supabase/migrations/20261012000300_module12_meeting_insert_returning.sql
-- Module 12 follow-up: preserve authorized INSERT ... RETURNING for meeting hosts.
-- A STABLE lookup of the meetings table cannot see the new row in the same
-- command's snapshot. Check host ownership directly on the row under review.
-- https://www.postgresql.org/docs/current/spi-visibility.html
-- No business records, privileges, or MFA rules are rewritten.

drop policy if exists meetings_select_same_org on public.meetings;
create policy meetings_select_same_org on public.meetings for select to authenticated
using (
  public.is_org_member(org_id)
  and (host_id = auth.uid() or public.can_access_meeting(id))
);


-- SOURCE: supabase/migrations/20261012000400_module12_remove_mfa.sql
-- Horace's revised requirement: approved-member sign-in without platform MFA.
-- Forward migration after Module 12. RLS, role checks, and meeting fixes stay enabled.
-- No users, MFA factors, enrollment timestamps, or business records are rewritten.

-- Remove only Module 12's named MFA policies, including tables added since rollout.
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
    where schemaname = 'public'
      and (policyname = 'module12_mfa_required'
        or (tablename in ('org_members', 'profiles') and policyname in (
          'module12_mfa_select', 'module12_mfa_insert', 'module12_mfa_update', 'module12_mfa_delete'))
        or (tablename = 'org_members' and policyname = 'org_members_mfa_setup_own'))
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end;
$$;

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
  );
$$;

create or replace function public.current_org_role(p_org_id uuid)
returns public.org_role
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select m.role
  from public.org_members m
  where m.org_id = p_org_id
    and m.user_id = auth.uid()
    and m.status = 'active'
    and m.removed_at is null
  limit 1;
$$;

create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select m.org_id
  from public.org_members m
  where m.user_id = auth.uid()
    and m.status = 'active'
    and m.removed_at is null
  order by m.joined_at
  limit 1;
$$;

create or replace function public.has_permission(p_org_id uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  with me as (
    select m.id, m.role
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
    limit 1
  ),
  override as (
    select mp.granted
    from public.member_permissions mp
    join me on me.id = mp.org_member_id
    where mp.permission_key = p_key
    limit 1
  ),
  role_default as (
    select true as granted
    from public.role_permissions rp
    join me on rp.role = me.role
    where rp.permission_key = p_key
    limit 1
  )
  select coalesce(
    (select granted from override),
    (select granted from role_default),
    false
  );
$$;

create or replace function public.current_permissions(p_org_id uuid)
returns setof text
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  with me as (
    select m.id, m.role
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.removed_at is null
    limit 1
  ),
  role_defaults as (
    select rp.permission_key
    from public.role_permissions rp
    join me on rp.role = me.role
  ),
  overrides as (
    select mp.permission_key, mp.granted
    from public.member_permissions mp
    join me on me.id = mp.org_member_id
  )
  select p.key
  from public.permissions p
  where coalesce(
    (select o.granted from overrides o where o.permission_key = p.key),
    (select true from role_defaults d where d.permission_key = p.key),
    false
  );
$$;

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select
    exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = p_conversation_id
        and cp.user_id = auth.uid()
    )
    or exists (
      select 1
      from public.conversations c
      join public.team_members tm on tm.team_id = c.team_id
      where c.id = p_conversation_id
        and c.kind = 'team'
        and tm.user_id = auth.uid()
        and tm.removed_at is null
        and public.is_org_member(c.org_id)
    );
$$;

create or replace function public.transfer_primary_admin(p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_actor    uuid := auth.uid();
  v_org_id   uuid;
  v_target   public.org_members%rowtype;
begin
  if v_actor is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  -- The caller must be a sitting, active Primary Admin.
  select m.org_id into v_org_id
  from public.org_members m
  where m.user_id = v_actor
    and m.role = 'primary_admin'
    and m.status = 'active'
    and m.removed_at is null
  limit 1;

  if v_org_id is null then
    raise exception 'Only the sitting Primary Admin may transfer control.' using errcode = '42501';
  end if;

  if p_target_user_id = v_actor then
    raise exception 'You already hold the Primary Admin role.' using errcode = '22023';
  end if;

  -- The recipient must already be an active member of the same organization.
  select * into v_target
  from public.org_members
  where org_id = v_org_id
    and user_id = p_target_user_id
    and status = 'active'
    and removed_at is null;

  if v_target.id is null then
    raise exception 'The intended recipient is not an active member of this organization.'
      using errcode = '22023';
  end if;

  -- Lift the guard for this transaction only.
  perform set_config('rh.allow_primary_admin_change', 'on', true);

  -- Demote first: the partial unique index permits only one Primary Admin at a time.
  update public.org_members
  set role = 'administrator'
  where org_id = v_org_id and user_id = v_actor;

  update public.org_members
  set role = 'primary_admin'
  where id = v_target.id;

  perform public.log_audit(
    v_org_id,
    'primary_admin.transferred',
    'org_member',
    v_target.id,
    jsonb_build_object('from_user_id', v_actor, 'to_user_id', p_target_user_id)
  );

  perform set_config('rh.allow_primary_admin_change', 'off', true);
end;
$$;

-- The retired enrollment API and helper have no remaining app callers.
-- No CASCADE: an unexpected catalog dependency aborts rather than removing other rules.
drop function if exists public.mark_mfa_enrolled();
drop function if exists public.session_mfa_satisfied();

delete from public.member_permissions where permission_key = 'security.mfa_required';
delete from public.role_permissions where permission_key = 'security.mfa_required';
delete from public.permissions where key = 'security.mfa_required';

commit;
