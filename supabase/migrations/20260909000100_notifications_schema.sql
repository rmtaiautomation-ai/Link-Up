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
