-- Robots Helper — Module 4, Phase 1
-- 13. Chat authorization: the participation gate, the conversation openers, the
--     message column trigger, and the Read Aloud gate.
--
-- Everything here is SECURITY DEFINER for the same reason Module 1's helpers are: a
-- policy that queries the table it protects re-enters its own RLS and recurses. That
-- exact bug was found and fixed once already (migration 20260902000300) — this module
-- does not reintroduce it, and every new policy goes through a helper.

-- ---------------------------------------------------------------------------
-- is_conversation_participant — extended for team conversations (spec §27, §30)
-- ---------------------------------------------------------------------------
-- The direct-conversation branch is byte-identical to migration 20260902000300, because
-- Module 2's dashboard depends on it and this module must not change what it means.
--
-- The team branch is deliberately LIVE rather than stored: a team conversation has no
-- conversation_participants rows at all, and access is recomputed from team_members on
-- every read. That is what makes spec §30 true — the moment Ivan's team_members row is
-- given a removed_at, his existing session stops being able to read that team's chat,
-- with no cache to expire and no token to revoke.
--
-- is_org_member() is also required on the team branch so a suspended account loses chat
-- access the same way it loses everything else (Module 1, Rule 6).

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

revoke execute on function public.is_conversation_participant(uuid) from public, anon;
grant execute on function public.is_conversation_participant(uuid) to authenticated;

comment on function public.is_conversation_participant(uuid) is
  'Whether the caller may read this conversation. Direct: a conversation_participants '
  'row (unchanged from Module 2). Team: a live, non-removed team_members row plus '
  'active org membership — never a stored snapshot, so removal from a team revokes '
  'chat access immediately (spec §30).';

-- ---------------------------------------------------------------------------
-- Message-level helpers
-- ---------------------------------------------------------------------------
-- Reactions, attachments, voice rows and delivery receipts all hang off a message, and
-- their policies must not query messages directly or they inherit its RLS. These two
-- helpers are the single hop from message to conversation.

create or replace function public.can_access_message(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.messages m
    where m.id = p_message_id
      and m.deleted_at is null
      and public.is_conversation_participant(m.conversation_id)
  );
$$;

revoke execute on function public.can_access_message(uuid) from public, anon;
grant execute on function public.can_access_message(uuid) to authenticated;

create or replace function public.message_org_id(p_message_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select c.org_id
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where m.id = p_message_id;
$$;

revoke execute on function public.message_org_id(uuid) from public, anon;
grant execute on function public.message_org_id(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- open_direct_conversation — spec §1, §31
-- ---------------------------------------------------------------------------
-- conversations and conversation_participants keep their INSERT revoked. Every direct
-- conversation in the system is created here and only here, so there is exactly one
-- surface to attack and exactly one place to test.

create or replace function public.open_direct_conversation(p_other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_me   uuid := auth.uid();
  v_org  uuid;
  v_conv uuid;
begin
  if v_me is null then
    raise exception 'You must be signed in to open a conversation.' using errcode = '42501';
  end if;

  if p_other_user_id = v_me then
    raise exception 'You cannot open a conversation with yourself.' using errcode = '42501';
  end if;

  -- Both sides must be active members of the same organization. This is the whole of
  -- spec §27's "only participants" rule at creation time, and it is also what stops a
  -- member of another organization from opening a channel into Robots Helper.
  if not public.shares_active_org(p_other_user_id) then
    raise exception 'That person is not an active member of your organization.'
      using errcode = '42501';
  end if;

  v_org := public.current_org_id();

  -- Reuse the existing conversation if these two already have one. "Exactly these two"
  -- is asserted by the count, so a group conversation can never be mistaken for a
  -- one-on-one one if group chat is ever added.
  select c.id into v_conv
  from public.conversations c
  where c.kind = 'direct'
    and c.org_id = v_org
    and exists (
      select 1 from public.conversation_participants p
      where p.conversation_id = c.id and p.user_id = v_me
    )
    and exists (
      select 1 from public.conversation_participants p
      where p.conversation_id = c.id and p.user_id = p_other_user_id
    )
    and (
      select count(*) from public.conversation_participants p
      where p.conversation_id = c.id
    ) = 2
  limit 1;

  if v_conv is not null then
    return v_conv;
  end if;

  insert into public.conversations (org_id, kind)
  values (v_org, 'direct')
  returning id into v_conv;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv, v_me), (v_conv, p_other_user_id);

  return v_conv;
end;
$$;

revoke execute on function public.open_direct_conversation(uuid) from public, anon;
grant execute on function public.open_direct_conversation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- team_conversation_id — spec §28, §29
-- ---------------------------------------------------------------------------

create or replace function public.team_conversation_id(p_team_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_me       uuid := auth.uid();
  v_org      uuid;
  v_archived timestamptz;
  v_conv     uuid;
begin
  if v_me is null then
    raise exception 'You must be signed in.' using errcode = '42501';
  end if;

  select t.org_id, t.archived_at into v_org, v_archived
  from public.teams t
  where t.id = p_team_id;

  if v_org is null then
    raise exception 'Team not found.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.team_members tm
    where tm.team_id = p_team_id and tm.user_id = v_me and tm.removed_at is null
  ) or not public.is_org_member(v_org) then
    raise exception 'You are not a member of that team.' using errcode = '42501';
  end if;

  -- No conversation_participants rows are written for a team conversation. Membership
  -- is the team's membership, evaluated live (see is_conversation_participant).
  select c.id into v_conv
  from public.conversations c
  where c.kind = 'team' and c.team_id = p_team_id;

  if v_conv is not null then
    return v_conv;
  end if;

  -- Spec §29: an archived team's existing history stays readable, but it is not an
  -- active conversation, so a brand-new one is never opened for it.
  if v_archived is not null then
    raise exception 'This team is archived, so it has no active conversation.'
      using errcode = '42501';
  end if;

  insert into public.conversations (org_id, kind, team_id)
  values (v_org, 'team', p_team_id)
  returning id into v_conv;

  return v_conv;
end;
$$;

revoke execute on function public.team_conversation_id(uuid) from public, anon;
grant execute on function public.team_conversation_id(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- last_message_at — maintained by the database, not the client
-- ---------------------------------------------------------------------------
-- conversations keeps its UPDATE revoked, so the conversation list's ordering column is
-- maintained here. It also means the ordering cannot be spoofed by a client (spec §25).

create or replace function public.touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  update public.conversations
  set last_message_at = new.created_at
  where id = new.conversation_id
    and (last_message_at is null or last_message_at < new.created_at);
  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert on public.messages
  for each row
  execute function public.touch_conversation_on_message();

-- ---------------------------------------------------------------------------
-- enforce_message_column_permissions — spec §20, §21, §22
-- ---------------------------------------------------------------------------
-- The third use of the pattern established by enforce_member_column_permissions
-- (migration 09) and enforce_team_column_permissions (migration 11). RLS is the coarse
-- first gate — you must be a participant to touch the row at all. This trigger is the
-- fine-grained second gate, and it is what makes "you may edit your own message" and
-- "only the Primary Admin may delete someone else's" true against a raw API call.
--
-- It also OWNS edited_at and deleted_by: the client cannot set them, cannot lie about
-- them, and cannot avoid them.

create or replace function public.enforce_message_column_permissions()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_actor uuid := auth.uid();
  v_org   uuid;
begin
  -- Identity and provenance are frozen for everyone, service role included. Re-pointing
  -- a message at a different conversation or a different sender is not a permission
  -- question — it is forgery.
  if new.id <> old.id
     or new.conversation_id <> old.conversation_id
     or new.sender_id <> old.sender_id
     or new.created_at <> old.created_at
     or new.kind <> old.kind then
    raise exception
      'A message cannot change its id, conversation, sender, kind or creation time.'
      using errcode = '42501';
  end if;

  -- Service-role tooling (seeds, dev_purge_test_data) bypasses the permission checks
  -- below, but never the identity freeze above.
  if v_actor is null then
    return new;
  end if;

  -- Editing the text: the author only (spec §20).
  if new.body is distinct from old.body then
    if v_actor <> old.sender_id then
      raise exception 'You can only edit your own messages.' using errcode = '42501';
    end if;
    if old.deleted_at is not null then
      raise exception 'That message no longer exists.' using errcode = '42501';
    end if;
    -- Owned by the trigger so it is always honest, and never rendered (spec §20).
    new.edited_at := now();
  elsif new.edited_at is distinct from old.edited_at then
    raise exception 'edited_at is set by the system, not by the client.'
      using errcode = '42501';
  end if;

  -- Deleting: the author, or a holder of messages.delete_any (spec §21, §22, §44).
  if new.deleted_at is distinct from old.deleted_at then
    v_org := public.message_org_id(old.id);

    if v_actor <> old.sender_id
       and not public.has_permission(v_org, 'messages.delete_any') then
      raise exception 'You can only delete your own messages.' using errcode = '42501';
    end if;

    -- Undeleting is not a feature. Spec §21 says a deleted message is gone.
    if old.deleted_at is not null then
      raise exception 'That message has already been deleted.' using errcode = '42501';
    end if;

    -- The trigger records who did it, so the audit record and the row agree.
    new.deleted_by := v_actor;
  elsif new.deleted_by is distinct from old.deleted_by then
    raise exception 'deleted_by is set by the system, not by the client.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_message_column_permissions() from public, anon, authenticated;

drop trigger if exists messages_enforce_column_permissions on public.messages;
create trigger messages_enforce_column_permissions
  before update on public.messages
  for each row
  execute function public.enforce_message_column_permissions();

comment on function public.enforce_message_column_permissions() is
  'Column-level permission enforcement on messages, layered on the coarser RLS policy. '
  'Author may edit body; author or a messages.delete_any holder may soft-delete; '
  'identity columns are frozen for everyone; edited_at and deleted_by are owned by the '
  'trigger so a client can neither set nor suppress them.';

-- ---------------------------------------------------------------------------
-- read_aloud_message — spec §15, §16
-- ---------------------------------------------------------------------------
-- Spec §15 is explicit that hiding the button is not enough: "the backend permission
-- must also prevent unauthorized use." This function is that backend permission, and it
-- is why the restriction is a testable claim rather than a UI decision — a non-holder
-- calling it directly over the API with their own valid token gets 42501.
--
-- Speech itself is synthesized in the browser at zero cost; the only thing that crosses
-- the wire is the text, and only for someone allowed to hear it.

create or replace function public.read_aloud_message(p_message_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_conv       uuid;
  v_org        uuid;
  v_body       text;
  v_kind       public.message_kind;
  v_transcript text;
begin
  select m.conversation_id, m.body, m.kind, c.org_id
    into v_conv, v_body, v_kind, v_org
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where m.id = p_message_id
    and m.deleted_at is null;

  -- Deliberately the same error for "no such message" and "not yours": a stranger
  -- probing ids learns nothing about which ones exist.
  if v_conv is null or not public.is_conversation_participant(v_conv) then
    raise exception 'Message not found.' using errcode = '42501';
  end if;

  if not public.has_permission(v_org, 'accessibility.read_aloud') then
    raise exception 'Read Aloud is not available for your account.' using errcode = '42501';
  end if;

  if v_kind = 'voice' then
    select vm.transcript into v_transcript
    from public.voice_messages vm
    where vm.message_id = p_message_id;
    return coalesce(v_transcript, '');
  end if;

  return v_body;
end;
$$;

revoke execute on function public.read_aloud_message(uuid) from public, anon;
grant execute on function public.read_aloud_message(uuid) to authenticated;

comment on function public.read_aloud_message(uuid) is
  'Returns a message''s speakable text, but only to a participant who holds '
  'accessibility.read_aloud (spec §15). The permission is hidden, so a non-holder can '
  'neither see the capability nor invoke it directly through the API.';

-- ---------------------------------------------------------------------------
-- is_message_sender — used by the attachment and voice policies
-- ---------------------------------------------------------------------------
-- You may attach a file to, or record a voice note on, your own message only. Asking
-- messages directly from those policies would re-enter its RLS, so this is the hop.

create or replace function public.is_message_sender(p_message_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.messages m
    where m.id = p_message_id
      and m.sender_id = auth.uid()
      and m.deleted_at is null
  );
$$;

revoke execute on function public.is_message_sender(uuid) from public, anon;
grant execute on function public.is_message_sender(uuid) to authenticated;
