# Plan: remove platform 2FA and retain approved-member sign-in

Date: October 12, 2026 (Asia/Manila).
Decision: Horace has requested removal of platform 2FA, as reported by Rommel.
Status: implementation prepared and locally validated; database application and live rollout are pending.

## Intended experience

An approved, active member signs in with email and password and opens the dashboard without QR enrollment, authenticator codes, or a second-factor challenge. This applies to Primary Admin, Administrator, Team Leader, and Team Member, including users who previously enrolled a factor.

“Email sign-in” means the existing email/password form. Passwordless email links or email codes would be a separate change. Remove Google sign-in from the application, and disable Google as a Supabase Auth provider during rollout. Google Drive integration is separate and remains unchanged.

Successful authentication alone must never grant organization membership. Administrator provisioning and valid invitation acceptance remain the routes to access; there is no public signup that automatically grants membership.

After successful authentication, someone without approved membership sees:

> You don't have access to Robots Helper yet. Please contact your administrator to request access.

Offer Sign out / Use another account. Keep separate messages for pending invitations and disabled accounts. For an unknown email or incorrect password, use the same login error for both: “We couldn't sign you in. Check your email and password. If you haven't been given access, contact your administrator.” Do not look up arbitrary email addresses to reveal which accounts exist.

## Phase 1 — inventory and acceptance criteria

- Record this as a change to the previous Module 12 MFA requirement; retain the historical QA evidence.
- Inventory app redirects, role-promotion checks, permission catalog entries, database policies/functions, test fixtures, and SQL generators.
- Review current organization/profile policies before removing MFA enrollment exceptions, especially active, suspended, removed, and invited membership behavior.
- Confirm sign-in method scope and create test coverage for new members and previously enrolled members across all roles.

Relevant files: `lib/auth/access.ts`, `app/(app)/layout.tsx`, `lib/members/actions.ts`, both `app/mfa-*` routes, `lib/auth/mfa-actions.ts`, `app/login/*`, `app/no-access/page.tsx`, and `proxy.ts`.

Completion: the new access rules and sign-in scope are explicit.

## Phase 2 — prepare a forward database migration

- Add a new migration after the three deployed Module 12 migrations. Do not edit or rerun old migrations against the existing project.
- Remove only the named MFA restrictive policies installed by Module 12, and the enrollment-specific `org_members_mfa_setup_own` policy after checking the ordinary own-membership policy.
- Restore non-MFA implementations of `is_org_member`, `current_org_role`, `current_org_id`, `has_permission`, `current_permissions`, `is_conversation_participant`, and `transfer_primary_admin`, retaining active membership, removed-member exclusions, organization scope, role restrictions, protected transfer behavior, and auditing.
- Retire the `security.mfa_required` catalog entry and related role/member mappings in dependency-safe order; retire the enrollment RPC once no application caller remains. Remove the unused MFA helper only after its policy/function dependencies have been removed.
- Preserve all meeting, call, invitation, tenant isolation, and meeting INSERT RETURNING fixes. Do not roll back Module 12 security as a whole or disable RLS.
- Keep `mfa_enrolled_at` and existing factor records initially to avoid unnecessary account changes. Verify that existing enrolled accounts work at password-only assurance without any app/database challenge. Direct modifications to `auth.mfa_factors` are outside this migration.
- Generate a small transactional SQL Editor apply file for the existing project. Regenerate the fresh-install SQL bundle so replaying all migrations ends with the new behavior.

Completion: actual password-only authenticated requests work for approved roles; outsiders, suspended/removed members, and cross-organization requests remain denied.

## Phase 3 — simplify application access

- Remove MFA states, assurance-level checks, and enrollment metadata requirements from `getAccessState`. Require an explicitly active, nonremoved membership; handle database errors without allowing access.
- Remove the layout's setup/challenge redirects and the role-promotion enrollment prerequisite. Preserve permission checks and protected Primary Admin transfer.
- Replace the old MFA pages with redirects through the normal access gate so saved URLs do not show obsolete QR/code screens or loop. Remove their client enrollment/challenge components and obsolete server action.
- Update login guidance and the no-access message. Verify pending/disabled screens and account switching.
- Keep sign-in validation, session refresh, email verification behavior, safe redirects, and member-only access enforcement.

Completion: all approved roles reach the app without 2FA, including accounts with previously verified factors.

## Phase 4 — replace MFA expectations and run regression checks

- Change authentication tests from mandatory MFA to password-only member access. Remove automatic TOTP enrollment/verification from shared policy/browser fixtures once the target database migration is applied.
- Keep a disposable previously enrolled account case to prove removing UI alone has not left an assurance-level database block.
- Test anonymous users, authenticated nonmembers, pending invitations, suspended/removed users, invalid credentials, unconfirmed email, sign-out, account switching, and direct protected-route requests.
- Verify own-organization access, denied foreign-organization access, invitation acceptance, administrator promotion, protected Primary Admin transfer, meetings INSERT RETURNING, chats, CRM, and webhook boundaries.
- Run typecheck, lint, production build, relevant policy tests, then the selected browser suite sequentially. Record fresh totals; previous 386/101 results do not validate this new change.

Completion: the updated automated checks pass and the real deployed database accepts approved password-only sessions.

## Phase 5 — coordinated rollout and live confirmation

1. Prepare and review the app change, new migration, apply file, and rollback procedure together. Validate against a separate test database if available; otherwise clearly distinguish local checks from checks awaiting SQL application.
2. Apply the small forward migration to the existing Supabase project and verify it committed. Keep the interval before app deployment short: old app code would still request MFA during that interval.
3. Commit/push the prepared application changes and confirm hosting deployment. A GitHub push alone is not deployment verification.
4. Sign out and sign in again using a real Primary Admin/Admin and ordinary member. Confirm no MFA screen, normal dashboard access, and outsider denial. Repeat with a previously enrolled account.
5. Update Module 12 reports/checklists to reflect the superseded MFA requirement and actual new test results. Other outstanding meeting/integration manual checks remain outstanding.

Rollback: prepare a forward restoration migration and revert the corresponding app commit together. Do not reapply the full schema or the original Module 9 rollout bundle. Retaining factor records/enrollment metadata supports restoration if needed.

Completion: the deployed app and database both use the new member-only sign-in policy, verified with real accounts.

## Scope and tradeoff

Removing 2FA reduces sign-in friction and removes the extra protection against a stolen password. It does not replace passwords, verified authentication, administrator-approved membership, role permissions, or organization isolation. Implementation should follow Horace's revised decision without introducing a new authentication method implicitly.

The screenshot includes authenticator enrollment material. Do not copy that material into source code, reports, test evidence, or GitHub.
