-- Robots Helper — Module 5, Phase 2
-- 18. Notifications schema extension and notification preferences.
--
-- Extends public.notifications with actor_id, body, event_id (deduplication),
-- and metadata. Creates notification_preferences for user-level notification
-- controls (spec §11, §12, §14).

-- ---------------------------------------------------------------------------
-- 1. Extend notification_kind enum
-- ---------------------------------------------------------------------------
alter type public.notification_kind add value if not exists 'team_message';
alter type public.notification_kind add value if not exists 'admin_action';

-- ---------------------------------------------------------------------------
-- 2. Extend notifications table
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column if not exists actor_id  uuid references public.profiles (id) on delete set null,
  add column if not exists body      text,
  add column if not exists event_id  text,
  add column if not exists metadata  jsonb not null default '{}'::jsonb;

-- Strict deduplication (spec §14): an event cannot generate duplicate
-- notifications for the same user.
create unique index if not exists notifications_user_event_unique
  on public.notifications (user_id, event_id)
  where event_id is not null;

-- Index for querying unread counts quickly
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

comment on column public.notifications.actor_id is
  'The profile id of the person whose action caused this notification (e.g. sender of a message).';

comment on column public.notifications.event_id is
  'Unique source event key (e.g. msg:<message_id>) used for strict deduplication (spec §14).';

-- ---------------------------------------------------------------------------
-- 3. notification_preferences table (spec §11, §12)
-- ---------------------------------------------------------------------------
create table if not exists public.notification_preferences (
  user_id                   uuid primary key references public.profiles (id) on delete cascade,
  messages                  boolean not null default true,
  meeting_reminders         boolean not null default true,
  client_bookings           boolean not null default true,
  meeting_reminder_minutes  integer[] not null default array[30, 5],
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

comment on table public.notification_preferences is
  'Personal notification settings per user (spec §11, §12). Toggling an option '
  'off suppresses generation of that notification kind.';
-- Robots Helper — Module 5, Phase 2
-- 19. Notification generation functions, triggers and read markers.
--
-- Implements:
--   1. public.create_notification() — SECURITY DEFINER notification generator
--      with preference checking and deduplication (spec §11, §14).
--   2. on_message_created_notify() trigger — automatic notification generation
--      when a message is sent to a direct conversation or team conversation (spec §16).
--   3. mark_notification_read() and mark_all_notifications_read() — read status (spec §6).

-- ---------------------------------------------------------------------------
-- 1. create_notification() — Safe generator
-- ---------------------------------------------------------------------------
create or replace function public.create_notification(
  p_org_id       uuid,
  p_user_id      uuid,
  p_kind         public.notification_kind,
  p_title        text,
  p_body         text default null,
  p_actor_id     uuid default null,
  p_related_type text default null,
  p_related_id   uuid default null,
  p_event_id     text default null,
  p_metadata     jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_prefs record;
  v_new_id uuid;
begin
  -- Check user notification preferences (spec §11, §12)
  select * into v_prefs
  from public.notification_preferences
  where user_id = p_user_id;

  if found then
    if (p_kind in ('message', 'team_message') and not v_prefs.messages) then
      return null;
    elsif (p_kind = 'meeting_soon' and not v_prefs.meeting_reminders) then
      return null;
    elsif (p_kind = 'client_booking' and not v_prefs.client_bookings) then
      return null;
    end if;
  end if;

  -- Insert with strict deduplication on (user_id, event_id)
  insert into public.notifications (
    org_id,
    user_id,
    kind,
    title,
    body,
    actor_id,
    related_type,
    related_id,
    event_id,
    metadata
  ) values (
    p_org_id,
    p_user_id,
    p_kind,
    p_title,
    p_body,
    p_actor_id,
    p_related_type,
    p_related_id,
    p_event_id,
    coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict (user_id, event_id) where event_id is not null do nothing
  returning id into v_new_id;

  return v_new_id;
end;
$$;

revoke execute on function public.create_notification(
  uuid, uuid, public.notification_kind, text, text, uuid, text, uuid, text, jsonb
) from public, anon;

grant execute on function public.create_notification(
  uuid, uuid, public.notification_kind, text, text, uuid, text, uuid, text, jsonb
) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. on_message_created_notify() — Real-time trigger on messages
-- ---------------------------------------------------------------------------
create or replace function public.on_message_created_notify()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_org_id       uuid;
  v_conv_kind    public.conversation_kind;
  v_team_id      uuid;
  v_sender_name  text;
  v_team_name    text;
  v_title        text;
  v_body         text;
  v_kind         public.notification_kind;
  r              record;
begin
  -- Deleted messages do not generate notifications
  if NEW.deleted_at is not null then
    return NEW;
  end if;

  -- Fetch conversation metadata
  select org_id, kind, team_id
  into v_org_id, v_conv_kind, v_team_id
  from public.conversations
  where id = NEW.conversation_id;

  if not found then
    return NEW;
  end if;

  -- Fetch sender name
  select coalesce(nullif(btrim(full_name), ''), 'Team member')
  into v_sender_name
  from public.profiles
  where id = NEW.sender_id;

  if v_conv_kind = 'team' then
    v_kind := 'team_message';
    select name into v_team_name from public.teams where id = v_team_id;
    v_title := v_sender_name || ' in ' || coalesce(v_team_name, 'team');
  else
    v_kind := 'message';
    v_title := v_sender_name;
  end if;

  -- Format preview body
  if NEW.kind = 'voice' then
    v_body := 'Sent a voice message';
  elsif length(btrim(NEW.body)) > 120 then
    v_body := substring(btrim(NEW.body) from 1 for 117) || '...';
  else
    v_body := btrim(NEW.body);
  end if;

  -- Fan out to direct conversation participants (excluding the sender)
  if v_conv_kind = 'direct' then
    for r in (
      select cp.user_id
      from public.conversation_participants cp
      where cp.conversation_id = NEW.conversation_id
        and cp.user_id <> NEW.sender_id
    ) loop
      perform public.create_notification(
        p_org_id       => v_org_id,
        p_user_id      => r.user_id,
        p_kind         => v_kind,
        p_title        => v_title,
        p_body         => v_body,
        p_actor_id     => NEW.sender_id,
        p_related_type => 'conversation',
        p_related_id   => NEW.conversation_id,
        p_event_id     => 'msg:' || NEW.id::text,
        p_metadata     => jsonb_build_object(
          'conversation_id', NEW.conversation_id,
          'message_id', NEW.id
        )
      );
    end loop;

  -- Fan out to active team members (excluding the sender)
  elsif v_conv_kind = 'team' and v_team_id is not null then
    for r in (
      select tm.user_id
      from public.team_members tm
      where tm.team_id = v_team_id
        and tm.removed_at is null
        and tm.user_id <> NEW.sender_id
    ) loop
      perform public.create_notification(
        p_org_id       => v_org_id,
        p_user_id      => r.user_id,
        p_kind         => v_kind,
        p_title        => v_title,
        p_body         => v_body,
        p_actor_id     => NEW.sender_id,
        p_related_type => 'conversation',
        p_related_id   => NEW.conversation_id,
        p_event_id     => 'msg:' || NEW.id::text,
        p_metadata     => jsonb_build_object(
          'conversation_id', NEW.conversation_id,
          'message_id', NEW.id,
          'team_id', v_team_id
        )
      );
    end loop;
  end if;

  return NEW;
end;
$$;

drop trigger if exists trg_messages_notify on public.messages;
create trigger trg_messages_notify
  after insert on public.messages
  for each row
  execute function public.on_message_created_notify();

-- ---------------------------------------------------------------------------
-- 3. Read status management (spec §6)
-- ---------------------------------------------------------------------------
create or replace function public.mark_notification_read(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_updated boolean := false;
begin
  update public.notifications
  set read_at = now()
  where id = p_notification_id
    and user_id = auth.uid()
    and read_at is null;

  v_updated := found;
  return v_updated;
end;
$$;

revoke execute on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_count integer;
begin
  update public.notifications
  set read_at = now()
  where user_id = auth.uid()
    and read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;
-- Robots Helper — Module 5, Phase 2
-- 20. Notifications RLS, grants and realtime publication.
--
-- Security rules:
--   1. notifications:
--      - SELECT: personal only (user_id = auth.uid() and is_org_member(org_id)) — from Module 2.
--      - UPDATE: only read_at column on own rows.
--      - INSERT: revoked from authenticated and anon (generated via triggers and vetted SECURITY DEFINER function).
--      - DELETE: revoked from authenticated and anon.
--   2. notification_preferences:
--      - SELECT, INSERT, UPDATE: strictly for own user_id = auth.uid().
--      - DELETE: revoked.
--   3. Realtime:
--      - Add public.notifications to supabase_realtime publication.
--      - Enable REPLICA IDENTITY FULL on public.notifications.

-- ---------------------------------------------------------------------------
-- 1. notifications table RLS & grants
-- ---------------------------------------------------------------------------
alter table public.notifications enable row level security;

-- Keep SELECT policy intact / reinforced
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid() and public.is_org_member(org_id));

-- Allow users to update their own notification read status
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update
  to authenticated
  using (user_id = auth.uid() and public.is_org_member(org_id))
  with check (user_id = auth.uid() and public.is_org_member(org_id));

-- Grant select and column-level update on read_at to authenticated
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Ensure insert and delete remain revoked from clients
revoke insert, delete on public.notifications from authenticated, anon;
revoke update on public.notifications from anon;

-- ---------------------------------------------------------------------------
-- 2. notification_preferences table RLS & grants
-- ---------------------------------------------------------------------------
alter table public.notification_preferences enable row level security;

drop policy if exists notification_preferences_select_own on public.notification_preferences;
create policy notification_preferences_select_own
  on public.notification_preferences for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists notification_preferences_insert_own on public.notification_preferences;
create policy notification_preferences_insert_own
  on public.notification_preferences for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists notification_preferences_update_own on public.notification_preferences;
create policy notification_preferences_update_own
  on public.notification_preferences for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.notification_preferences to authenticated;
revoke all on public.notification_preferences from anon;
revoke delete on public.notification_preferences from authenticated;

-- ---------------------------------------------------------------------------
-- 3. Realtime publication (spec §8)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end
$$;

alter table public.notifications replica identity full;
