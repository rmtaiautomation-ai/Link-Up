# Platform 2FA removal implementation record

Date: October 12, 2026 (Asia/Manila).
Decision owner: Horace, as reported by Rommel.
Current status: **database migration applied and implementation validated; GitHub deployment is pending**.

## Implemented

- Active Primary Admins, Administrators, Team Leaders, and Team Members pass the application access gate without an authenticator assurance check.
- The application no longer reads `mfa_enrolled_at` to decide access or blocks an Administrator promotion when that timestamp is empty.
- The QR enrollment and authenticator challenge clients were removed. Saved `/mfa-setup` and `/mfa-challenge` links now redirect through the normal member-only application gate.
- Authenticated people without active membership receive: “You don't have access to Robots Helper yet. Please contact your administrator to request access.”
- Invalid email and invalid password still share one generic sign-in error, preventing account discovery.
- The login page now offers email/password only. Google Drive remains unchanged. Disabling the Google provider in Supabase Auth is a rollout step because provider availability is project configuration, not application code.
- Browser and database QA helpers now use password-only sessions. A direct database regression case covers a previously enrolled account signing in with a fresh AAL1 session.

## Preserved security boundaries

- Supabase authentication and verified sessions remain required.
- There is no public application signup or automatic organization membership.
- Active membership, suspension/removal checks, role permissions, organization isolation, Primary Admin protection and transfer auditing remain.
- RLS remains enabled. Meeting, call, invitation, webhook, CRM, and meeting INSERT RETURNING fixes are unchanged.
- Existing MFA factors and `mfa_enrolled_at` values are retained. The app simply stops requiring them, and retaining them supports a coordinated rollback.

## Database rollout

For the already deployed project, apply only `APPLY_MODULE12_REMOVE_MFA.sql`. Do not rerun `APPLY_MODULE12_FIXES.sql` or the complete schema.

The forward migration:

1. Drops only the named Module 12 MFA restrictive policies.
2. Restores the authorization helper definitions that existed before the MFA layer while preserving active-member and tenant checks.
3. Retires the MFA enrollment RPC/helper and removes the obsolete MFA permission catalog entry.
4. Does not rewrite users, memberships, factors, timestamps, or business records.

A coordinated rollback file is included, but it must only be used with a rollback to the previous application version.

## Validation completed before database rollout

- TypeScript: PASS.
- ESLint with zero warnings: PASS.
- Focused local regression: 42/42 PASS across nine files.
- Next.js 16.3.2 production build: PASS.

## Validation completed after database rollout

- Direct database security: 6/6 PASS, including password-only Administrator access, a previously enrolled Administrator at AAL1, meeting INSERT RETURNING, tenant isolation, and invitation privacy.
- Full policy regression: 389/389 PASS across 27 files.
- Focused browser authentication: 4/4 PASS. Anonymous internal routes redirect to login; email/password Admin access works without 2FA; retired MFA links return to the app; a nonmember reaches the contact-admin screen; sign-out invalidates access.
- Disposable QA cleanup: complete; zero `rh-test-*` users and organizations remained after the focused run.
- TypeScript, ESLint with zero warnings, production build, and SQL scope inspection: PASS.

## Remaining rollout steps

- Push the validated application change and confirm the hosting deployment.
- Real sign-in for Primary Admin/Admin, ordinary member, and an account without membership on the deployed site.
- Google disabled under Supabase Authentication providers.

The earlier Module 12 MFA evidence remains historical evidence for the requirement that was in effect when it was produced; it is not evidence for this revised behavior.
