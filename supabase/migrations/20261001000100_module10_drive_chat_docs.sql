-- Robots Helper — Module 10, Phase 1
-- Save Long Chat Text to Google Drive (Spec §1-§47)
-- 
-- 1. drive_routing_rules: deterministic keyword/phrase routing to Drive folders.
-- 2. chat_saved_drive_docs: record of messages saved as native Google Docs.
-- 3. chat.save_to_drive permission: granted to primary_admin by default,
--    available to grant to Team Leaders and Members.

-- ---------------------------------------------------------------------------
-- 1. drive_routing_rules table
-- ---------------------------------------------------------------------------

create table if not exists public.drive_routing_rules (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id) on delete cascade,
  keyword       text not null,
  folder_name   text not null,
  folder_id     text,
  priority      integer not null default 100,
  match_type    text not null default 'contains' check (match_type in ('exact', 'starts_with', 'contains')),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  constraint drive_routing_rules_org_keyword unique (org_id, keyword)
);

create index if not exists drive_routing_rules_org_idx 
  on public.drive_routing_rules (org_id, priority asc);

comment on table public.drive_routing_rules is
  'Deterministic folder routing rules mapping message keywords or phrases to Google Drive folders (Module 10).';

alter table public.drive_routing_rules enable row level security;

-- Org members can view routing rules to preview/resolve destination folders
create policy drive_routing_rules_select on public.drive_routing_rules
  for select to authenticated
  using (public.is_org_member(org_id));

-- Only admins/primary_admin can insert, update, or delete routing rules
create policy drive_routing_rules_insert_admin on public.drive_routing_rules
  for insert to authenticated
  with check (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

create policy drive_routing_rules_update_admin on public.drive_routing_rules
  for update to authenticated
  using (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

create policy drive_routing_rules_delete_admin on public.drive_routing_rules
  for delete to authenticated
  using (
    org_id in (
      select org_id from public.org_members
      where user_id = auth.uid() and role in ('primary_admin', 'administrator') and status = 'active'
    )
  );

grant select, insert, update, delete on public.drive_routing_rules to authenticated;

-- ---------------------------------------------------------------------------
-- 2. chat_saved_drive_docs table
-- ---------------------------------------------------------------------------

create table if not exists public.chat_saved_drive_docs (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references public.organizations (id) on delete cascade,
  message_id        uuid not null references public.messages (id) on delete cascade,
  drive_file_id     text not null,
  drive_file_name   text not null,
  drive_folder_name text not null,
  drive_url         text not null,
  saved_by          uuid not null references public.profiles (id),
  created_at        timestamptz not null default now()
);

create index if not exists chat_saved_drive_docs_msg_idx 
  on public.chat_saved_drive_docs (message_id);

create index if not exists chat_saved_drive_docs_org_idx 
  on public.chat_saved_drive_docs (org_id);

create index if not exists chat_saved_drive_docs_saved_by_idx 
  on public.chat_saved_drive_docs (saved_by);

comment on table public.chat_saved_drive_docs is
  'Permanent record of chat messages saved as native Google Docs in Google Drive (Module 10).';

alter table public.chat_saved_drive_docs enable row level security;

-- Read policy: active member who participates in the message conversation
create policy chat_saved_drive_docs_select on public.chat_saved_drive_docs
  for select to authenticated
  using (
    public.is_org_member(org_id)
    and exists (
      select 1 from public.messages m
      where m.id = message_id
        and public.is_conversation_participant(m.conversation_id)
    )
  );

-- Insert policy: active member with chat.save_to_drive permission saving as themselves
create policy chat_saved_drive_docs_insert on public.chat_saved_drive_docs
  for insert to authenticated
  with check (
    public.is_org_member(org_id)
    and public.has_permission(org_id, 'chat.save_to_drive')
    and saved_by = auth.uid()
    and exists (
      select 1 from public.messages m
      where m.id = message_id
        and public.is_conversation_participant(m.conversation_id)
    )
  );

grant select, insert on public.chat_saved_drive_docs to authenticated;

-- ---------------------------------------------------------------------------
-- 3. New Permission: chat.save_to_drive
-- ---------------------------------------------------------------------------

insert into public.permissions (key, description, hidden) values
  ('chat.save_to_drive', 'Save chat messages to Google Drive as native Docs', false)
on conflict (key) do update
  set description = excluded.description,
      hidden      = excluded.hidden;

-- Primary Admin Horace possesses this permission by default (§3)
insert into public.role_permissions (role, permission_key) values
  ('primary_admin', 'chat.save_to_drive')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 4. Seed default routing rules for existing organizations
-- ---------------------------------------------------------------------------

insert into public.drive_routing_rules (org_id, keyword, folder_name, priority, match_type)
select 
  o.id as org_id,
  r.keyword,
  r.folder_name,
  r.priority,
  r.match_type
from public.organizations o
cross join (
  values
    ('Solar', 'Solar', 10, 'contains'),
    ('Contractor', 'Contractor', 20, 'contains'),
    ('Social Media', 'Social Media', 30, 'contains'),
    ('Automation', 'Automation', 40, 'contains'),
    ('AI Bookkeeper', 'AI Bookkeeper', 50, 'contains'),
    ('Robots Helper', 'Robots Helper', 60, 'contains')
) as r(keyword, folder_name, priority, match_type)
on conflict (org_id, keyword) do nothing;
