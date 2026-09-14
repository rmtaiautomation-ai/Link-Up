-- Robots Helper — Module 6, Phase 1
-- 01. Meetings calling schema: Jitsi room support, call signalling, notification kinds.
--
-- Three changes in this file:
--   1. Extend public.meetings with the columns Jitsi calling requires.
--   2. New table public.call_signals — real-time ringing state for person-to-person calls.
--   3. Extend public.notification_kind with 'incoming_call' and 'missed_call'.
--
-- RLS strategy:
--   * meetings      — existing org-member read policy stays. Add host-only insert/update.
--   * call_signals  — only the caller and callee may read or write their own signal row.

-- ---------------------------------------------------------------------------
-- 1. Extend public.meetings
-- ---------------------------------------------------------------------------
-- Add the columns that make a meeting row into a Jitsi calling record.
-- All new columns use `add column if not exists` so the migration is idempotent
-- against an environment where it has already been applied.

alter table public.meetings
  add column if not exists room_id          text unique,
  add column if not exists meeting_type     text not null default 'call'
                           check (meeting_type in ('call', 'team_meeting', 'instant')),
  add column if not exists team_id          uuid references public.teams (id),
  add column if not exists host_id          uuid references public.profiles (id),
  add column if not exists status           text not null default 'pending'
                           check (status in ('pending', 'ringing', 'active', 'declined', 'missed', 'ended')),
  add column if not exists started_at       timestamptz,
  add column if not exists ended_at         timestamptz,
  add column if not exists duration_seconds integer;

comment on column public.meetings.room_id is
  'Unique Jitsi room identifier. Generated as a random UUID-based string — not guessable.';

comment on column public.meetings.meeting_type is
  'call = person-to-person; team_meeting = all team members; instant = ad-hoc from Dashboard.';

comment on column public.meetings.status is
  'Lifecycle state of the meeting. pending → ringing → active → ended (or declined / missed).';

comment on column public.meetings.host_id is
  'The profile that initiated the meeting / call.';

-- Index to quickly find active meetings a user is hosting.
create index if not exists meetings_host_status_idx
  on public.meetings (host_id, status);

-- Index for looking up a meeting by its Jitsi room ID.
create index if not exists meetings_room_id_idx
  on public.meetings (room_id)
  where room_id is not null;

-- ---------------------------------------------------------------------------
-- 2. New table: public.call_signals
-- ---------------------------------------------------------------------------
-- Carries the real-time state of a single ringing call. One row per
-- person-to-person call attempt. Team meetings do NOT create a call_signal —
-- they fan-out via notifications instead.

create table if not exists public.call_signals (
  id            uuid primary key default gen_random_uuid(),
  meeting_id    uuid not null references public.meetings (id) on delete cascade,
  caller_id     uuid not null references public.profiles (id),
  callee_id     uuid not null references public.profiles (id),
  status        text not null default 'ringing'
                check (status in ('ringing', 'answered', 'declined', 'missed', 'cancelled')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  constraint call_signals_no_self_call check (caller_id <> callee_id)
);

comment on table public.call_signals is
  'One row per person-to-person call attempt. Realtime subscribers watch this table '
  'to show the incoming call banner and the caller''s Calling... overlay.';

-- The callee needs to quickly find their ringing signals.
create index if not exists call_signals_callee_ringing_idx
  on public.call_signals (callee_id, status)
  where status = 'ringing';

-- The caller needs to watch their own outgoing signals.
create index if not exists call_signals_caller_idx
  on public.call_signals (caller_id, created_at desc);

-- Only one active ringing signal per callee at a time (prevents spam).
create unique index if not exists call_signals_one_active_per_callee
  on public.call_signals (callee_id)
  where status = 'ringing';

-- ---------------------------------------------------------------------------
-- 3. Extend notification_kind enum
-- ---------------------------------------------------------------------------
-- Add the two new call-related notification kinds. The IF NOT EXISTS guard makes
-- the statement idempotent — safe to run more than once.

alter type public.notification_kind add value if not exists 'incoming_call';
alter type public.notification_kind add value if not exists 'missed_call';

-- ---------------------------------------------------------------------------
-- 4. RLS — meetings (write path)
-- ---------------------------------------------------------------------------
-- The existing meetings_select_same_org SELECT policy (from 20260902000200) still
-- covers reading. We restore write privileges and add policies now that meetings
-- have a real write path in Module 6.

grant insert, update on public.meetings to authenticated;
grant insert on public.meeting_participants to authenticated;

-- Hosts may insert meetings in their own org.
create policy meetings_insert_own_org
  on public.meetings for insert
  to authenticated
  with check (
    public.is_org_member(org_id)
    and host_id = auth.uid()
  );

-- Only the host may update status, started_at, ended_at, duration_seconds.
create policy meetings_update_host_only
  on public.meetings for update
  to authenticated
  using (host_id = auth.uid() and public.is_org_member(org_id));

-- Participants may add themselves to a meeting.
create policy meeting_participants_insert_own
  on public.meeting_participants for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.meetings m
      where m.id = meeting_id
        and public.is_org_member(m.org_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 5. RLS — call_signals
-- ---------------------------------------------------------------------------
alter table public.call_signals enable row level security;

-- Only the caller or callee may read a signal that involves them.
create policy call_signals_select_participant
  on public.call_signals for select
  to authenticated
  using (caller_id = auth.uid() or callee_id = auth.uid());

-- Only the caller may create a signal.
create policy call_signals_insert_caller
  on public.call_signals for insert
  to authenticated
  with check (caller_id = auth.uid());

-- Both caller and callee may update a signal (answer / decline / cancel).
create policy call_signals_update_participant
  on public.call_signals for update
  to authenticated
  using (caller_id = auth.uid() or callee_id = auth.uid());

-- Grant to authenticated role.
grant select, insert, update on public.call_signals to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Realtime publication
-- ---------------------------------------------------------------------------
-- call_signals needs Realtime so IncomingCallBanner and CallingOverlay can
-- subscribe without polling. Mirrors the pattern from 20260907000400.

do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;
end;
$$;

alter publication supabase_realtime add table public.call_signals;
