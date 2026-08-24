-- Robots Helper — Module 1, Phase 2
-- 06. Reference data: the permission catalog, role defaults, the organization,
--     the five teams, and the Primary Admin bootstrap address.
--
-- Idempotent throughout, so re-running it is safe.

-- ---------------------------------------------------------------------------
-- Permission catalog
-- ---------------------------------------------------------------------------

insert into public.permissions (key, description, hidden) values
  ('org.manage_settings',       'Change organization name, settings, and defaults',        false),
  ('org.view_audit_log',        'Read the audit log of privileged actions',                false),
  ('members.invite',            'Invite a new person into the organization',               false),
  ('members.change_role',       'Change a member''s role or per-member permissions',       false),
  ('members.suspend',           'Suspend or re-enable a member''s account',                false),
  ('members.remove',            'Remove a member from the organization',                   false),
  ('teams.create',              'Create a new team',                                       false),
  ('teams.rename',              'Rename an existing team',                                 false),
  ('teams.archive',             'Archive or restore a team',                               false),
  ('teams.manage_members',      'Add or remove people from a team',                        false),
  ('security.mfa_required',     'This role is required to enrol in two-factor authentication', false),
  -- Hidden: never listed to anyone who does not hold it. No greyed-out control,
  -- no org-wide setting to find. Module 1 builds the permission, not the feature.
  ('accessibility.read_aloud',  'Use the Read Aloud (text-to-speech) capability',          true)
on conflict (key) do update
  set description = excluded.description,
      hidden      = excluded.hidden;

-- ---------------------------------------------------------------------------
-- Role defaults
-- ---------------------------------------------------------------------------
-- Primary Admin: everything, including the hidden Read Aloud capability.
insert into public.role_permissions (role, permission_key)
select 'primary_admin', key from public.permissions
on conflict do nothing;

-- Administrator: full day-to-day management, but NOT organization settings and NOT
-- the hidden capability. An Administrator is powerful, not equivalent to the owner.
insert into public.role_permissions (role, permission_key) values
  ('administrator', 'org.view_audit_log'),
  ('administrator', 'members.invite'),
  ('administrator', 'members.change_role'),
  ('administrator', 'members.suspend'),
  ('administrator', 'members.remove'),
  ('administrator', 'teams.create'),
  ('administrator', 'teams.rename'),
  ('administrator', 'teams.archive'),
  ('administrator', 'teams.manage_members'),
  ('administrator', 'security.mfa_required')
on conflict do nothing;

-- Team Leader and Team Member: deliberately NO defaults.
-- The spec requires that a Team Leader receives only the permissions specifically
-- granted to them, so every capability they have arrives through member_permissions.
-- Reading their own org, teams and colleagues is handled by RLS, not by a permission.

-- ---------------------------------------------------------------------------
-- The organization
-- ---------------------------------------------------------------------------

insert into public.organizations (name, slug)
values ('Robots Helper', 'robots-helper')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Teams (Section 1 of the specification)
-- ---------------------------------------------------------------------------
-- Stored as data, exactly as the spec requires: creatable, renameable, archivable,
-- restorable. Nothing in the application hard-codes this list.

insert into public.teams (org_id, name, slug, description)
select o.id, t.name, t.slug, t.description
from public.organizations o
cross join (values
  ('Social Media Video Creation',    'social-media-video-creation',    null),
  ('Social Media Posting',           'social-media-posting',           null),
  ('Solar Appointment Setting',      'solar-appointment-setting',      null),
  ('Contractor Appointment Setting', 'contractor-appointment-setting', null),
  ('Construction Matchmaking',       'construction-matchmaking',
     'Final name may change later — rename in place, do not recreate.')
) as t(name, slug, description)
where o.slug = 'robots-helper'
on conflict (org_id, slug) do nothing;

-- ---------------------------------------------------------------------------
-- Primary Admin bootstrap address
-- ---------------------------------------------------------------------------
-- >>> REPLACE THIS VALUE with Horace's real sign-in address before he signs in. <<<
--
-- Until it is replaced, no one is bootstrapped as Primary Admin — the trigger simply
-- finds no match. That is the safe failure: nobody gets the role by accident.
--
-- Matching is case-insensitive and requires a VERIFIED email.

insert into public.app_config (key, value)
values ('primary_admin_email', 'REPLACE_WITH_HORACE_EMAIL@example.com')
on conflict (key) do nothing;

-- To change it later:
--   update public.app_config set value = 'horace@company.com' where key = 'primary_admin_email';
