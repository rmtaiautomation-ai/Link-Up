-- Robots Helper — Module 2, Phase 1
-- 01. Dashboard data model: enums, tables, and the presence helper.
--
-- Every table here is read-only in Module 2. No insert/update/delete policy is
-- written for any of them — RLS with no matching policy denies the operation, which
-- is deliberate: nothing in this module writes, so nothing should be able to.
--
-- Each table is scoped to the module that will eventually own its write path, and a
-- comment says so, per MODULE-2-PLAN.md §14 ("what I will NOT build in Module 2").

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.notification_kind as enum (
  'client_booking',
  'message',
  'meeting_soon',
  'file',
  'follow_up'
);

create type public.presence_status as enum (
  'available',
  'in_a_meeting',
  'away',
  'offline'
);

-- ---------------------------------------------------------------------------
-- meetings + meeting_participants — Upcoming Meetings (spec §5)
-- ---------------------------------------------------------------------------
-- Presentation and data structure only. No Cal.com fields, no Jitsi room, no join
-- URL — those belong to the Cal.com and Jitsi modules named on the Later-Modules list.

create table public.meetings (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  title        text not null,
  client_name  text,
  company_name text,
  purpose      text,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  created_by   uuid references public.profiles (id),
  created_at   timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint meetings_ends_after_starts check (ends_at > starts_at)
);

comment on table public.meetings is
  'Dashboard preview data for Module 2. Cal.com scheduling and Jitsi rooms are a '
  'later module — this table has no columns for either.';

create index meetings_org_starts_idx on public.meetings (org_id, starts_at);

create table public.meeting_participants (
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  primary key (meeting_id, user_id)
);

create index meeting_participants_user_idx on public.meeting_participants (user_id);

-- ---------------------------------------------------------------------------
-- client_bookings — New Client Bookings (spec §6)
-- ---------------------------------------------------------------------------
-- Exactly the four fields the spec approved for this card. Phone number and address
-- are deliberately absent from the schema, not merely hidden from the UI — the full
-- client record system is a later module.

create table public.client_bookings (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  client_name   text not null,
  company_name  text,
  reason        text,
  meeting_time  timestamptz not null,
  assigned_to   uuid references public.profiles (id),
  acknowledged_at timestamptz,
  created_at    timestamptz not null default now()
);

comment on table public.client_bookings is
  'Dashboard preview data for Module 2. The full client CRM is a later module; this '
  'table carries only the four fields approved for the Dashboard card.';

create index client_bookings_org_created_idx on public.client_bookings (org_id, created_at desc);

-- ---------------------------------------------------------------------------
-- conversations / conversation_participants / messages — Recent Chats (spec §7)
-- ---------------------------------------------------------------------------
-- Read-only in Module 2: no compose action, no realtime subscription, no /chats
-- interface. The Chat module owns writing to these tables.

create table public.conversations (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations (id),
  title          text,
  last_message_at timestamptz,
  created_at     timestamptz not null default now()
);

comment on table public.conversations is
  'Dashboard preview data for Module 2. The Chat module owns sending, reactions, '
  'and realtime delivery — none of that exists here.';

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  primary key (conversation_id, user_id)
);

create index conversation_participants_user_idx on public.conversation_participants (user_id);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id),
  body            text not null,
  created_at      timestamptz not null default now()
);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);

-- ---------------------------------------------------------------------------
-- client_follow_ups — Active Client Follow-Ups (spec §8)
-- ---------------------------------------------------------------------------

create table public.client_follow_ups (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id),
  client_name   text not null,
  company_name  text,
  label         text not null,
  due_on        date,
  owner_user_id uuid references public.profiles (id),
  completed_at  timestamptz,
  created_at    timestamptz not null default now()
);

comment on table public.client_follow_ups is
  'Dashboard preview data for Module 2. The complete follow-up system (assignment '
  'workflow, history, reminders) is a later module — this is read-only surfacing.';

create index client_follow_ups_org_due_idx
  on public.client_follow_ups (org_id, due_on)
  where completed_at is null;

-- ---------------------------------------------------------------------------
-- notifications — Unified Notifications (spec §11)
-- ---------------------------------------------------------------------------
-- Personal, not just org-scoped: a notification belongs to one user_id. This is the
-- table the Definition of Done's "cannot see another user's private Dashboard
-- information" test is written against.

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         public.notification_kind not null,
  title        text not null,
  related_type text,
  related_id   uuid,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);

comment on table public.notifications is
  'Dashboard preview data for Module 2. Delivery, push, email, and fan-out are the '
  'notification engine, a later module — rows here are seeded, not generated.';

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- presence_for — derived status, never stored, never set by hand (spec §10)
-- ---------------------------------------------------------------------------
-- "In a meeting" beats time-based staleness: an active meeting is checked first.
-- Thresholds are deliberately simple, per spec §4/§10 — a full real-time presence
-- system is a later module. This is the one place the rule lives, so that module
-- can replace the body without touching a single component.
--
-- Returns null for a user who does not share an active org with the caller, so this
-- cannot be used to enumerate presence for accounts the caller has no business
-- seeing.

create or replace function public.presence_for(p_user_id uuid)
returns public.presence_status
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select case
    when not (p_user_id = auth.uid() or public.shares_active_org(p_user_id)) then null

    when exists (
      select 1
      from public.meeting_participants mp
      join public.meetings m on m.id = mp.meeting_id
      where mp.user_id = p_user_id
        and m.cancelled_at is null
        and now() between m.starts_at and m.ends_at
    ) then 'in_a_meeting'::public.presence_status

    when exists (
      select 1 from public.profiles pr
      where pr.id = p_user_id and pr.last_seen_at >= now() - interval '5 minutes'
    ) then 'available'::public.presence_status

    when exists (
      select 1 from public.profiles pr
      where pr.id = p_user_id and pr.last_seen_at >= now() - interval '30 minutes'
    ) then 'away'::public.presence_status

    else 'offline'::public.presence_status
  end;
$$;
