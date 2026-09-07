-- Robots Helper — Module 4, Phase 1
-- 12. Chat schema: conversation kinds, message lifecycle, reactions, attachments,
--     voice messages and delivery receipts.
--
-- WHAT ALREADY EXISTED
--
-- Module 2 created conversations / conversation_participants / messages to back a
-- read-only "Recent Chats" dashboard card. Module 4 EXTENDS those tables rather than
-- replacing them: no data is moved, no ids change, and the Module 2 dashboard query
-- keeps working unaltered.
--
-- WHAT THIS ADDS
--
--   * conversation kind (direct | team) and the team relationship        — spec §1, §28
--   * message kind (text | voice), edit and soft-delete columns          — spec §20, §21, §22
--   * message_reactions, with the eleven approved emoji pinned in the DB — spec §13
--   * message_attachments                                                — spec §11, §42
--   * voice_messages (audio + transcript, kept 1:1 and separate)          — spec §17–19, §42
--   * message_deliveries — Sent / Delivered only, never Read              — spec §23
--   * the messages.delete_any permission key                             — spec §22, §44
--
-- Rule 4 (no hard deletes) is preserved throughout: nothing here grants DELETE, and
-- both "delete a message" and "remove a reaction" are timestamp columns, not row removal.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'conversation_kind') then
    create type public.conversation_kind as enum ('direct', 'team');
  end if;
  if not exists (select 1 from pg_type where typname = 'message_kind') then
    create type public.message_kind as enum ('text', 'voice');
  end if;
  if not exists (select 1 from pg_type where typname = 'transcript_status') then
    -- 'unsupported' is a first-class state, not a failure: browser speech recognition
    -- is Chrome/Edge only, and a voice message must stay playable regardless (spec §18).
    create type public.transcript_status as enum ('pending', 'ready', 'failed', 'unsupported');
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- conversations — kind and the team relationship
-- ---------------------------------------------------------------------------

alter table public.conversations
  add column if not exists kind    public.conversation_kind not null default 'direct',
  add column if not exists team_id uuid references public.teams (id);

-- A team conversation has a team; a direct one never does. Enforced by the database so
-- no code path can produce a half-shaped row.
alter table public.conversations
  drop constraint if exists conversations_kind_team_agree;
alter table public.conversations
  add constraint conversations_kind_team_agree check (
    (kind = 'team'   and team_id is not null) or
    (kind = 'direct' and team_id is null)
  );

-- Spec §28: each active team has exactly ONE primary shared conversation. A partial
-- unique index is what makes "exactly one" true no matter who calls what.
create unique index if not exists conversations_one_per_team
  on public.conversations (team_id)
  where kind = 'team';

-- Module 2 never indexed org_id; every Module 4 list query filters on it.
create index if not exists conversations_org_idx on public.conversations (org_id);

-- ---------------------------------------------------------------------------
-- messages — kind, edit, soft delete
-- ---------------------------------------------------------------------------

alter table public.messages
  add column if not exists kind       public.message_kind not null default 'text',
  -- Recorded, never rendered. Spec §20 forbids an "Edited" label; the column exists so
  -- the audit trail and future search know the message changed.
  add column if not exists edited_at  timestamptz,
  -- Spec §21: a deleted message disappears completely from the conversation. It is a
  -- timestamp rather than a DELETE because spec §22 simultaneously requires an audit
  -- record naming the message, and Rule 4 forbids destroying business rows.
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles (id);

-- A text message must actually say something; a voice message carries its content in
-- voice_messages instead, so an empty body is correct there.
alter table public.messages
  drop constraint if exists messages_text_has_body;
alter table public.messages
  add constraint messages_text_has_body check (
    kind <> 'text' or length(btrim(body)) > 0
  );

-- The read pattern is always "this conversation, chronological, not deleted".
create index if not exists messages_conversation_live_idx
  on public.messages (conversation_id, created_at)
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- message_reactions — spec §13
-- ---------------------------------------------------------------------------
-- The eleven approved emoji are pinned in a CHECK constraint, written as explicit
-- unicode escapes so the set cannot drift with file encoding. An unapproved emoji is
-- rejected by the database, not merely absent from the UI.
--
--   U+1F44D thumbs up          U+2764 U+FE0F red heart     U+2615 hot beverage
--   U+1F389 party popper       U+1F57A man dancing         U+1F44F clapping hands
--   U+1F60A smiling face       U+1F525 fire                U+2705 check mark button
--   U+1F64F folded hands       U+1F602 face with tears of joy

create table if not exists public.message_reactions (
  message_id uuid        not null references public.messages (id) on delete cascade,
  user_id    uuid        not null references public.profiles (id) on delete cascade,
  emoji      text        not null,
  created_at timestamptz not null default now(),
  -- Un-reacting is a timestamp, not a row delete — Rule 4 applies here too.
  removed_at timestamptz,
  primary key (message_id, user_id, emoji),
  constraint message_reactions_approved_emoji check (
    emoji in (
      U&'\+01F44D',
      U&'\2764\FE0F',
      U&'\2615',
      U&'\+01F389',
      U&'\+01F57A',
      U&'\+01F44F',
      U&'\+01F60A',
      U&'\+01F525',
      U&'\2705',
      U&'\+01F64F',
      U&'\+01F602'
    )
  )
);

create index if not exists message_reactions_live_idx
  on public.message_reactions (message_id)
  where removed_at is null;

-- ---------------------------------------------------------------------------
-- message_attachments — spec §11, §42
-- ---------------------------------------------------------------------------
-- storage_path points into the private chat-attachments bucket. Google Drive is the
-- intended long-term home (spec §11); keeping the pointer in its own column is what
-- makes that migration a backfill later rather than a schema change.

create table if not exists public.message_attachments (
  id           uuid        primary key default gen_random_uuid(),
  message_id   uuid        not null references public.messages (id) on delete cascade,
  storage_path text        not null unique,
  file_name    text        not null,
  mime_type    text        not null,
  byte_size    bigint      not null check (byte_size > 0),
  created_at   timestamptz not null default now()
);

create index if not exists message_attachments_message_idx
  on public.message_attachments (message_id);

-- ---------------------------------------------------------------------------
-- voice_messages — spec §17, §18, §19, §42
-- ---------------------------------------------------------------------------
-- One row per voice message, kept separate so messages stays narrow and so spec §42's
-- distinct "voice messages" and "voice transcripts" structures are both honoured.

create table if not exists public.voice_messages (
  id                uuid                     primary key default gen_random_uuid(),
  message_id        uuid                     not null unique references public.messages (id) on delete cascade,
  storage_path      text                     not null unique,
  duration_seconds  integer                  not null check (duration_seconds >= 0),
  transcript        text,
  transcript_status public.transcript_status not null default 'pending',
  created_at        timestamptz              not null default now()
);

-- ---------------------------------------------------------------------------
-- message_deliveries — spec §23
-- ---------------------------------------------------------------------------
-- THIS IS NOT A READ RECEIPT. It records that a message reached a recipient's client,
-- never that anyone opened or looked at it. Spec §23 explicitly rules out Read/Seen,
-- and no "Seen" is ever derived from this table.

create table if not exists public.message_deliveries (
  message_id   uuid        not null references public.messages (id) on delete cascade,
  user_id      uuid        not null references public.profiles (id) on delete cascade,
  delivered_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Permission catalog — spec §22, §44
-- ---------------------------------------------------------------------------
-- Deleting somebody else's message is the Primary Admin's power. It is NOT added to the
-- administrator default list: an Administrator is powerful, not the owner. It can still
-- be granted person-by-person through member_permissions, like every other key.

insert into public.permissions (key, description, hidden) values
  ('messages.delete_any', 'Delete another person''s chat message', false)
on conflict (key) do update
  set description = excluded.description,
      hidden      = excluded.hidden;

-- Migration 06 gave the Primary Admin every key that existed at the time. A key added
-- later has to be granted explicitly, or the Primary Admin would silently lack it.
insert into public.role_permissions (role, permission_key)
values ('primary_admin', 'messages.delete_any')
on conflict do nothing;

comment on table public.message_deliveries is
  'Sent/Delivered only (spec §23). Records arrival at a recipient device, never that '
  'anyone read the message. No Read or Seen status is derived from this table.';

comment on column public.messages.deleted_at is
  'Soft delete. RLS hides the row from everyone including its author, so the message '
  'disappears completely from the product (spec §21), while the admin-deletion audit '
  'record (spec §22) still has something to point at and Rule 4 is not broken.';

comment on column public.messages.edited_at is
  'Set by the enforce_message_column_permissions trigger, never by the client. Stored '
  'but deliberately never rendered — spec §20 forbids an "Edited" label.';
