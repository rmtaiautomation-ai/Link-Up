-- Robots Helper — Module 4, Phase 1
-- 15. Chat file storage and realtime delivery.
--
-- Two things this project has never used before: Supabase Storage and Supabase Realtime.
-- Both are wired here, and both are gated by the same participation rule as everything
-- else, because "the interface does not show it" has never been the security model here.

-- ---------------------------------------------------------------------------
-- The attachment bucket — spec §11
-- ---------------------------------------------------------------------------
-- Private. A file in this bucket is reachable only through a signed URL issued to
-- someone who passes the policies below.
--
-- file_size_limit is 50 MB, which is the Supabase FREE PLAN'S HARD CEILING, not a design
-- choice. Spec §11 asks for 100 MB. Raising it requires the Pro plan; when that happens
-- this number and MAX_ATTACHMENT_BYTES in lib/chat/files.ts are the only two places to
-- change. Recorded for Horace in LATER-MODULES.md and the completion report.

insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-attachments', 'chat-attachments', false, 52428800)
on conflict (id) do update
  set public          = excluded.public,
      file_size_limit = excluded.file_size_limit;

-- ---------------------------------------------------------------------------
-- Object paths, and reading a conversation id out of one
-- ---------------------------------------------------------------------------
-- Every object is stored at:  <conversation_id>/<message_id>/<file name>
--
-- The policies need the conversation id from the path, but a malformed or hostile name
-- must not raise — an uncastable path simply yields null, and null fails the
-- participation check. Voice recordings live in the same bucket under the same shape;
-- they are attachments with a different mime type as far as storage is concerned.

create or replace function public.chat_object_conversation(p_name text)
returns uuid
language sql
immutable
as $$
  select case
    when split_part(p_name, '/', 1) ~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then split_part(p_name, '/', 1)::uuid
    else null
  end;
$$;

revoke execute on function public.chat_object_conversation(text) from public, anon;
grant execute on function public.chat_object_conversation(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage policies
-- ---------------------------------------------------------------------------
-- storage.objects lives outside the public schema, so none of this module's other
-- revokes reach it. Its rules are written explicitly here.

drop policy if exists chat_attachments_select_participant on storage.objects;
create policy chat_attachments_select_participant
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and public.is_conversation_participant(public.chat_object_conversation(name))
  );

drop policy if exists chat_attachments_insert_participant on storage.objects;
create policy chat_attachments_insert_participant
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chat-attachments'
    and public.is_conversation_participant(public.chat_object_conversation(name))
    and owner = auth.uid()
  );

-- No update and no delete policy, on purpose. An uploaded file is not editable and not
-- removable by a user — the same shape as Rule 4 for business rows. The only exception
-- is the server-side cleanup of a rejected upload, which runs with the service role and
-- is not subject to these policies.

-- ---------------------------------------------------------------------------
-- Realtime — spec §24
-- ---------------------------------------------------------------------------
-- Subscriptions run on the subscriber's own token, so Row Level Security applies to the
-- stream exactly as it applies to a query: a non-participant subscribed to messages
-- receives nothing for a conversation they cannot read. tests/policy/chat.test.ts proves
-- that rather than assuming it.
--
-- Guarded because a table added twice to a publication is an error, and this file has to
-- stay re-runnable.

do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'message_deliveries'
  ) then
    alter publication supabase_realtime add table public.message_deliveries;
  end if;
end
$$;

-- An UPDATE event has to carry enough of the old row for a subscriber to know which
-- message changed when it is edited or deleted.
alter table public.messages replica identity full;
alter table public.message_reactions replica identity full;

comment on function public.chat_object_conversation(text) is
  'Extracts the conversation id from a chat-attachments object path. Returns null for a '
  'malformed path rather than raising, so a hostile object name fails the participation '
  'check instead of erroring the policy.';
