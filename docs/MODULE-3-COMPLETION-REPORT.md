# Robots Helper — Module 3 Completion Report

**Builder:** Rommel
**Module:** People & Teams
**Version:** 1.0
**Date:** 2026-09-05

## Overall Result: **PASS**

**24 of 24 required tests pass.** Every test proven live against the real system and the
real database — nothing here is asserted from theory.

The People area (`/people`) and Teams area (`/teams`, `/teams/[teamId]`) are fully
functional: every active member appears exactly once with name, email, role, account
status, and the teams they belong to; every active team shows its member count, its
Team Leader(s), and Active/Archived status; teams can be created, renamed, archived, and
restored; members can be added to and removed from teams without losing their account or
their membership in other teams. Backend authorization was attacked directly with real
signed-in users' own tokens — 176 automated policy tests, 25 of them new for Module 3 —
never inferred from what the interface shows or hides.

---

## Tests

| Test | Result | Notes |
|---|---|---|
| People area | PASS | Loads at `/people` for any active, authenticated member |
| Active members | PASS | Active members render; removed/suspended handled per account-state rules from Module 1 |
| Unique person display | PASS | A member seeded onto multiple teams renders exactly once, with team chips for each — proven live, not by reading the source |
| Roles | PASS | Role shown as text (`RoleBadge`), never color alone |
| Team membership display | PASS | Each person's team chips reflect a grouped query keyed to `user_id` |
| Active teams | PASS | `/teams` lists name, member count, leader(s), and Active status per team |
| Create team | PASS | `createTeam` gated on `teams.create`; a Team Member and a Team Leader with no grant were both attacked directly and rejected |
| Rename team | PASS | `renameTeam` gated on `teams.rename`; never rewrites `slug` or `id` — proven by a dedicated test |
| Add member to team | PASS | `teams.manage_members` adds an existing member; no duplicate account created |
| Remove member from team | PASS | Soft delete — `team_members.removed_at` set; the person stays in People and in every other team |
| Multiple team membership | PASS | A person on two teams has two `team_members` rows and one `org_members` row, same `user_id`; removing one membership leaves the other intact |
| Team Leader assignment | PASS | `setTeamMemberRole` promotes/demotes `team_role`; two people can both be `leader` on the same team at once |
| Team Leader permissions | PASS | A Team Leader with no explicit grant holds none of the `teams.*`/`members.*` actions; a narrowly-granted member (e.g. only `teams.create`) can do exactly that action and nothing else |
| Archive team | PASS | `archiveTeam` gated on `teams.archive`; archived teams disappear from the active list |
| Restore team | PASS | `archived_at` cleared through the same gate; team reappears in the active list with history intact |
| Historical preservation | PASS | Archiving a team does not delete its `team_members` rows; renaming keeps `id` and membership unchanged; removing someone from a team leaves a `removed_at` row behind rather than deleting it |
| Primary Admin protection | PASS | Re-verified after Module 3 mutations: an Administrator still cannot demote, suspend, or remove the Primary Admin |
| Backend authorization | PASS | See "Problems Found" — a real gap was caught and fixed here, not merely tested for the first time |
| Organization isolation | PASS | A member of Org B reads zero of Org A's teams/members, cannot add themselves to an Org A team, and an Org B Administrator cannot rename or archive an Org A team |
| Desktop 1440px | PASS | `/people` and `/teams` confirmed with `assertNoHorizontalOverflow`; a deliberately long team name wraps instead of overflowing |
| Tablet 768px | PASS | Same checks at 768px |
| Phone 375px | PASS | Same checks at 375px; layout collapses cleanly |
| Light mode | PASS | Full pass in light theme; no new tokens introduced, `tests/design/contrast.test.ts` unchanged and still green |
| Dark mode | PASS | Same checks repeated in dark theme |
| Accessibility | PASS | Keyboard reachable; every visible control has a real accessible name; every enabled interactive control clears the 44×44px target size |

**24 of 24 PASS.**

---

## Problems Found

**1. A real security bug — the coarse `teams` UPDATE policy was still exploitable, because the fix for it was never applied to the database.** The Module 3 plan identified, up front, that the `teams` RLS policy grants UPDATE on the *whole row* to anyone holding `teams.rename` **or** `teams.archive` — meaning a rename-only holder could quietly archive a team, and an archive-only holder could quietly rename one. The fix (a column-level `BEFORE UPDATE` trigger, `enforce_team_column_permissions()`, mirroring the same fix already shipped for `org_members`) was written as migration `20260904000100_team_column_permissions.sql` and even had a permanent check added to `supabase/verify.sql` — but the migration itself was never pasted into the live Supabase project. This is the same class of gap Module 2's report already caught once (two Module 1 fixes that existed in the repo but not in the database). Caught this time by the two paired negative tests written specifically to prove the opposite claim: `a member granted only teams.rename CANNOT archive a team` and `a member granted only teams.archive CANNOT rename a team` — both failed against the live database before the fix was applied, both pass after. Fixed by applying the migration to the live project; re-verified with the full 176-test policy suite, zero regressions.

---

## Fixes Completed

| Problem | Fix |
|---|---|
| `enforce_team_column_permissions()` trigger existed in the repo but not in the live database, leaving `teams.rename`/`teams.archive` holders able to touch the column they were not granted | Applied migration `20260904000100_team_column_permissions.sql` to the live Supabase project; confirmed present via `supabase/verify.sql`'s existing check for `teams_enforce_column_permissions` |

---

## Retest Results

**All required tests passed: YES**

- **176 database and policy tests** — including 25 tests in `tests/policy/teams.test.ts` written specifically for Module 3 (cross-column permission gating, multi-team membership, multi-leader teams, historical preservation, organization isolation, and Primary Admin protection re-verified after team mutations) — all passing, run live against the project's real Supabase instance with real signed-in users' tokens, never the service-role key
- **53 browser tests** (`npm run test:e2e`) — People/Teams flows, responsive layout at 375/768/1440px in both themes, accessibility (target size, accessible names), plus the full pre-existing dashboard, auth, and top-bar-navigation suites — all passing, confirming the subsequent home-page and navigation redesign work (see Unfinished Items) introduced no regression
- `npm run typecheck`, `npm run lint`, and `npm run build` all clean
- Full suite re-run a final time after the trigger fix; same result, no regressions in Module 1's or Module 2's existing tests

**229 tests total (176 policy + 53 e2e). 229 passing.**

---

## Screenshots / Evidence

Captured against the real demo accounts, stored in `screenshots/`, all reproducible by
running `tests/e2e/people-teams.spec.ts`:

- `people-light.png` / `people-dark.png` — People directory, 1440px
- `teams-light.png` / `teams-dark.png` — Teams list, 1440px
- `people-phone.png` / `teams-phone.png` — 375px
- `people-tablet.png` — 768px
- `team-detail.png` — a team detail page showing an assigned Team Leader
- `teams-archived.png` — the Teams list with the Archived section open and a Restore action visible

---

## Unfinished Items

Everything on this list is a deliberate Module 3 boundary or a disclosed scope note, not a
silent gap:

- **Permanent team deletion** (spec §17) — deliberately deferred. Archive/restore covers
  the normal "retire a team" need; `DELETE` remains revoked from every application role
  database-wide.
- **Invitation workflow** (spec §30) — not built. `org_members.status = 'invited'` and the
  `team_members` many-to-many stay compatible with a future invite-by-email or invite-link
  flow.
- **Chat / Call placeholders** on People & Teams screens (spec §28) — not added; real Chat
  is Module 4.
- **A navigation redesign happened after Module 3's own feature work, outside Module 3's
  approved scope.** Spec §22 explicitly said not to redesign the navigation for this
  module. Between the last Module 3 feature commit and this report, the top navigation
  was changed twice — first to a left-edge hover/click drawer, then to the current
  auto-hiding top bar — along with home-page card styling. This was design/UI work
  requested separately from the Module 3 spec, not a Module 3 deliverable, and is
  disclosed here for that reason. It does not affect this report's PASS result: the full
  People/Teams e2e suite (`tests/e2e/people-teams.spec.ts`) and a dedicated
  `tests/e2e/topnav.spec.ts` suite both pass against the current top bar, confirming no
  regression from the redesign. Flagging it so the Primary Admin is aware the approved
  nav boundary was crossed, even though the result is functionally sound.

---

## Builder Sign-Off

**Rommel:** _________________________ **Date:** _________________________

## Primary Admin Review

*Do not proceed to Module 4 until the Primary Admin has reviewed this report and approved the module.*

**Primary Admin Approval:** _________________________ **Date:** _________________________
