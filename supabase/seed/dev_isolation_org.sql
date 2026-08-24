-- Robots Helper — DEV FIXTURE ONLY. Never run this against production.
--
-- Creates a second, throwaway organization. Its only purpose is to make the claim
-- "users cannot access another organization's records" testable rather than assumed:
-- Phase 3 signs in as a member of Robots Helper and asserts that every read of this
-- org returns zero rows.
--
-- Named with a ZZ_ prefix so it is obvious and sorts last if it ever appears in a list.

insert into public.organizations (name, slug)
values ('ZZ_ISOLATION_TEST_ORG', 'zz-isolation-test-org')
on conflict (slug) do nothing;

insert into public.teams (org_id, name, slug, description)
select o.id, 'ZZ Isolation Team', 'zz-isolation-team',
       'Dev fixture. If a Robots Helper member can see this row, cross-org isolation is broken.'
from public.organizations o
where o.slug = 'zz-isolation-test-org'
on conflict (org_id, slug) do nothing;

-- Note: no members are seeded here. Phase 3 creates the test users through Supabase
-- Auth so their auth.users rows, profiles, and sessions are real rather than faked —
-- a fabricated membership row would not prove anything about how the API behaves.

-- To remove the fixture before any production use:
--   delete from public.teams where org_id = (select id from public.organizations where slug = 'zz-isolation-test-org');
--   delete from public.organizations where slug = 'zz-isolation-test-org';
-- (Run as the table owner / service role; DELETE is revoked from application roles.)
