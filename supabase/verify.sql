-- Robots Helper — Phase 2 verification.
-- Paste into the Supabase SQL Editor after running the schema. Every row must say PASS.
-- This checks the schema landed correctly; the security PROOFS (an Administrator
-- failing to demote the Primary Admin, cross-org reads returning nothing) are Phase 3
-- and need real signed-in users.

with checks as (

  select 'Tables created (10 expected)' as check_name,
         count(*)::text || ' found' as detail,
         count(*) = 10 as ok
  from pg_tables
  where schemaname = 'public'
    and tablename in ('organizations','profiles','org_members','teams','team_members',
                      'permissions','role_permissions','member_permissions','app_config','audit_log')

  union all
  select 'Enums created (3 expected)',
         count(*)::text || ' found',
         count(*) = 3
  from pg_type where typname in ('org_role','member_status','team_role')

  union all
  select 'Module 2 Dashboard tables created (8 expected)',
         count(*)::text || ' found',
         count(*) = 8
  from pg_tables
  where schemaname = 'public'
    and tablename in ('meetings','meeting_participants','client_bookings','conversations',
                      'conversation_participants','messages','client_follow_ups','notifications')

  union all
  select 'Module 2 enums created (2 expected)',
         count(*)::text || ' found',
         count(*) = 2
  from pg_type where typname in ('notification_kind','presence_status')

  union all
  select 'presence_for() is SECURITY DEFINER',
         count(*)::text || ' found',
         count(*) = 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname = 'presence_for'

  union all
  select 'is_conversation_participant() is SECURITY DEFINER',
         count(*)::text || ' found',
         count(*) = 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname = 'is_conversation_participant'

  union all
  -- Module 4 note: 'messages' deliberately leaves this list. The chat module grants
  -- INSERT and UPDATE on it (never DELETE), gated by the participation policies and the
  -- enforce_message_column_permissions trigger. Every other Module 2 table is still
  -- read-only, and this check proves none of them quietly gained a write path.
  select 'Module 2 read-only tables still reject writes (messages & notifications write-paths documented)',
         count(*)::text || ' privilege(s) still granted',
         count(*) = 0
  from information_schema.table_privileges
  where table_schema = 'public'
    and table_name in ('meetings','meeting_participants','client_bookings','conversations',
                       'conversation_participants','client_follow_ups')
    and privilege_type in ('INSERT','UPDATE','DELETE')
    and grantee in ('authenticated','anon')

  union all
  select 'Module 2 tables unreadable by anon',
         count(*)::text || ' privilege(s) still granted',
         count(*) = 0
  from information_schema.table_privileges
  where table_schema = 'public'
    and table_name in ('meetings','meeting_participants','client_bookings','conversations',
                       'conversation_participants','messages','client_follow_ups','notifications')
    and grantee = 'anon'

  union all
  select 'RLS enabled on every table',
         count(*) filter (where not c.relrowsecurity)::text || ' table(s) without RLS',
         count(*) filter (where not c.relrowsecurity) = 0
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'

  union all
  select 'Helper functions are SECURITY DEFINER',
         count(*)::text || ' found',
         count(*) >= 10
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and p.proname in ('is_org_member','current_org_role','current_org_id','shares_active_org',
                      'team_org_id','member_org_id','has_permission','current_permissions',
                      'holds_permission_anywhere','permission_is_visible','handle_new_user',
                      'protect_primary_admin','transfer_primary_admin','log_audit')

  union all
  select 'One-Primary-Admin index exists',
         coalesce(max(indexname), 'MISSING'),
         count(*) = 1
  from pg_indexes
  where schemaname = 'public' and indexname = 'org_members_one_primary_admin'

  union all
  select 'Primary Admin protection trigger exists',
         coalesce(max(tgname), 'MISSING'),
         count(*) = 1
  from pg_trigger
  where tgname = 'org_members_protect_primary_admin' and not tgisinternal

  union all
  select 'Column-level member permission trigger exists',
         coalesce(max(tgname), 'MISSING'),
         count(*) = 1
  from pg_trigger
  where tgname = 'org_members_enforce_column_permissions' and not tgisinternal

  union all
  select 'can_manage_member() exists (widened profile visibility)',
         count(*)::text || ' found',
         count(*) = 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname = 'can_manage_member'

  union all
  select 'Module 3: team column-permission trigger exists',
         coalesce(max(tgname), 'MISSING'),
         count(*) = 1
  from pg_trigger
  where tgname = 'teams_enforce_column_permissions' and not tgisinternal

  union all
  select 'Module 3: enforce_team_column_permissions() is SECURITY DEFINER',
         count(*)::text || ' found',
         count(*) = 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname = 'enforce_team_column_permissions'

  union all
  select 'Module 3: teams.* permission keys present (4 expected)',
         count(*)::text || ' found',
         count(*) = 4
  from public.permissions
  where key in ('teams.create','teams.rename','teams.archive','teams.manage_members')

  union all
  select 'Module 3: teams and team_members still grant no DELETE',
         count(*)::text || ' privilege(s) still granted',
         count(*) = 0
  from information_schema.table_privileges
  where table_schema = 'public' and table_name in ('teams','team_members')
    and privilege_type = 'DELETE' and grantee in ('authenticated','anon')

  union all
  select 'auth.users triggers exist (2 expected)',
         count(*)::text || ' found',
         count(*) = 2
  from pg_trigger
  where tgname in ('on_auth_user_created','on_auth_user_verified') and not tgisinternal

  union all
  select 'DELETE revoked from authenticated on all business tables',
         count(*)::text || ' table(s) still grant DELETE',
         count(*) = 0
  from information_schema.table_privileges
  where table_schema = 'public' and privilege_type = 'DELETE'
    and grantee in ('authenticated','anon')

  union all
  select 'app_config unreadable by authenticated',
         count(*)::text || ' privilege(s) granted',
         count(*) = 0
  from information_schema.table_privileges
  where table_schema = 'public' and table_name = 'app_config'
    and grantee in ('authenticated','anon')

  union all
  select 'Organization seeded',
         coalesce(max(name), 'MISSING'),
         count(*) = 1
  from public.organizations where slug = 'robots-helper'

  union all
  select 'Teams seeded (5 expected)',
         count(*)::text || ' found',
         count(*) = 5
  from public.teams t
  join public.organizations o on o.id = t.org_id
  where o.slug = 'robots-helper'

  union all
  select 'Permission catalog seeded (12 expected)',
         count(*)::text || ' found',
         count(*) = 12
  from public.permissions

  union all
  select 'Read Aloud is hidden',
         case when bool_and(hidden) then 'hidden = true' else 'VISIBLE — WRONG' end,
         bool_and(hidden)
  from public.permissions where key = 'accessibility.read_aloud'

  union all
  select 'Team Leader has no default permissions',
         count(*)::text || ' default(s) found',
         count(*) = 0
  from public.role_permissions where role = 'team_leader'

  union all
  select 'Administrator cannot manage org settings by default',
         count(*)::text || ' found (expected 0)',
         count(*) = 0
  from public.role_permissions
  where role = 'administrator' and permission_key = 'org.manage_settings'

  union all
  select 'Administrator does not hold Read Aloud',
         count(*)::text || ' found (expected 0)',
         count(*) = 0
  from public.role_permissions
  where role = 'administrator' and permission_key = 'accessibility.read_aloud'

  union all
  select 'Primary Admin email is configured',
         case
           when value like 'REPLACE_WITH%' then 'STILL A PLACEHOLDER — no one will be bootstrapped'
           else 'set to ' || value
         end,
         value not like 'REPLACE_WITH%'
  from public.app_config where key = 'primary_admin_email'


  union all
  select 'Module 4: chat tables created (4 expected)',
         count(*)::text || ' found',
         count(*) = 4
  from pg_tables
  where schemaname = 'public'
    and tablename in ('message_reactions','message_attachments','voice_messages','message_deliveries')

  union all
  select 'Module 4: message column-permission trigger exists',
         coalesce(max(tgname), 'MISSING'),
         count(*) = 1
  from pg_trigger
  where tgname = 'messages_enforce_column_permissions' and not tgisinternal

  union all
  select 'Module 4: last_message_at trigger exists',
         coalesce(max(tgname), 'MISSING'),
         count(*) = 1
  from pg_trigger
  where tgname = 'messages_touch_conversation' and not tgisinternal

  union all
  select 'Module 4: chat functions are SECURITY DEFINER (7 expected)',
         count(*)::text || ' found',
         count(*) = 7
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
    and p.proname in ('can_access_message','message_org_id','is_message_sender',
                      'open_direct_conversation','team_conversation_id','read_aloud_message',
                      'delete_message')

  union all
  select 'Module 4: messages.delete_any exists and is Primary-Admin-only by default',
         count(*)::text || ' role default(s) — expected 1 (primary_admin)',
         count(*) = 1
  from public.role_permissions
  where permission_key = 'messages.delete_any'

  union all
  select 'Module 4: Administrator does not hold messages.delete_any by default',
         count(*)::text || ' found (expected 0)',
         count(*) = 0
  from public.role_permissions
  where role = 'administrator' and permission_key = 'messages.delete_any'

  union all
  select 'Module 4: chat tables still grant no DELETE',
         count(*)::text || ' privilege(s) still granted',
         count(*) = 0
  from information_schema.table_privileges
  where table_schema = 'public'
    and table_name in ('messages','message_reactions','message_attachments',
                       'voice_messages','message_deliveries')
    and privilege_type = 'DELETE' and grantee in ('authenticated','anon')

  union all
  -- Creation must stay funnelled through open_direct_conversation() and
  -- team_conversation_id(); a direct INSERT grant here would be a second, untested door.
  select 'Module 4: conversations still reject direct writes',
         count(*)::text || ' privilege(s) still granted',
         count(*) = 0
  from information_schema.table_privileges
  where table_schema = 'public'
    and table_name in ('conversations','conversation_participants')
    and privilege_type in ('INSERT','UPDATE','DELETE')
    and grantee in ('authenticated','anon')

  union all
  select 'Module 4: one conversation per team is enforced by a unique index',
         coalesce(max(indexname), 'MISSING'),
         count(*) = 1
  from pg_indexes
  where schemaname = 'public' and indexname = 'conversations_one_per_team'

  union all
  select 'Module 4: chat-attachments bucket exists and is private',
         coalesce(max(case when public then 'PUBLIC — should be private'
                           else 'private, limit ' || (file_size_limit / 1048576)::text || ' MB' end),
                  'MISSING'),
         count(*) filter (where not public) = 1
  from storage.buckets
  where id = 'chat-attachments'

  union all
  select 'Module 4: realtime publishes the chat tables (3 expected)',
         count(*)::text || ' found',
         count(*) = 3
  from pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public'
    and tablename in ('messages','message_reactions','message_deliveries')

  union all
  select 'Module 5: notification_preferences table created and has RLS',
         case when count(*) = 1 then 'present with RLS' else 'MISSING' end,
         count(*) = 1
  from pg_tables t
  join pg_class c on c.relname = t.tablename
  where t.schemaname = 'public' and t.tablename = 'notification_preferences'
    and c.relrowsecurity

  union all
  select 'Module 5: notifications has actor_id, body, event_id, metadata columns',
         count(*)::text || ' of 4 columns present',
         count(*) = 4
  from information_schema.columns
  where table_schema = 'public' and table_name = 'notifications'
    and column_name in ('actor_id', 'body', 'event_id', 'metadata')

  union all
  select 'Module 5: notifications deduplication unique index exists',
         coalesce(max(indexname), 'MISSING'),
         count(*) = 1
  from pg_indexes
  where schemaname = 'public' and indexname = 'notifications_user_event_unique'

  union all
  select 'Module 5: create_notification() is SECURITY DEFINER',
         count(*)::text || ' found',
         count(*) = 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname = 'create_notification'

  union all
  select 'Module 5: mark_notification_read() is SECURITY DEFINER',
         count(*)::text || ' found',
         count(*) = 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.proname = 'mark_notification_read'

  union all
  select 'Module 5: trg_messages_notify trigger exists on messages',
         coalesce(max(tgname), 'MISSING'),
         count(*) = 1
  from pg_trigger
  where tgname = 'trg_messages_notify' and not tgisinternal

  union all
  select 'Module 5: realtime publishes notifications table',
         count(*)::text || ' found',
         count(*) = 1
  from pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public'
    and tablename = 'notifications'

  union all
  select 'Module 5: notifications still grants no DELETE',
         count(*)::text || ' DELETE privilege(s) granted',
         count(*) = 0
  from information_schema.table_privileges
  where table_schema = 'public' and table_name = 'notifications'
    and privilege_type = 'DELETE' and grantee in ('authenticated','anon')
)
select case when ok then 'PASS' else 'FAIL' end as result, check_name, detail
from checks
order by ok, check_name;
