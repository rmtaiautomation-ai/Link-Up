-- Robots Helper — Module 2, security fix found by tests/policy/dashboard.test.ts.
-- 03. Break the RLS recursion on conversation_participants.
--
-- THE BUG
--
-- conversation_participants_select_own_conversations (migration 20260902000200) checked
-- membership by querying conversation_participants from inside its own SELECT policy:
--
--   using (exists (select 1 from conversation_participants me where ...))
--
-- This is exactly the trap migration 20260825000200's own header warns about for
-- org_members: a policy on a table that queries that same table recurses through its
-- own RLS. is_org_member() exists specifically so org_members never has to do this.
-- conversation_participants, conversations, and messages all made the same mistake,
-- since conversations_select_participant and messages_select_participant both queried
-- conversation_participants directly too, inheriting the broken self-reference.
--
-- Proven directly: a real participant, signed in with their own token, read zero rows
-- of their own conversation and its messages (tests/policy/dashboard.test.ts, "an actual
-- participant CAN read their own conversation and its messages" — failed before this
-- migration, passes after).
--
-- THE FIX
--
-- The same pattern Module 1 already established: a SECURITY DEFINER helper function
-- that reads conversation_participants as its owner, bypassing RLS rather than
-- re-entering it. All three affected policies are dropped and recreated to call it.

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = auth.uid()
  );
$$;

revoke execute on function public.is_conversation_participant(uuid) from public, anon;
grant execute on function public.is_conversation_participant(uuid) to authenticated;

drop policy if exists conversations_select_participant on public.conversations;
create policy conversations_select_participant
  on public.conversations for select
  to authenticated
  using (public.is_conversation_participant(id));

drop policy if exists conversation_participants_select_own_conversations on public.conversation_participants;
create policy conversation_participants_select_own_conversations
  on public.conversation_participants for select
  to authenticated
  using (public.is_conversation_participant(conversation_id));

drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant
  on public.messages for select
  to authenticated
  using (public.is_conversation_participant(conversation_id));

comment on function public.is_conversation_participant(uuid) is
  'Whether the caller is a participant in this conversation. SECURITY DEFINER so the '
  'three policies that need it do not re-enter conversation_participants'' own RLS — '
  'the same reason is_org_member() exists for org_members.';
