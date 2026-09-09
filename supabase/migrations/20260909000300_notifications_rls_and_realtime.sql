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
