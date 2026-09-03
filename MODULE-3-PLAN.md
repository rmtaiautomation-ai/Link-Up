# Robots Helper — Module 3 Build Plan

**People & Teams** · Builder: Rommel · Primary Admin / Approver: Horace · Plan date: 2026-09-04
Status: **APPROVED — build in progress**

Governing rule, unchanged:
**Build → Test → Fix → Retest → Pass → Submit Report → Primary Admin Approval → Next Module**

---

## 0. What Module 3 actually is

One sentence: *a People directory and a Teams management area that show who is in Robots
Helper, what teams they belong to, and who leads each team — with create / rename /
archive / restore / add-member / remove-member / assign-leader all permission-gated and
proven against the backend, at 1440px / 768px / 375px in light and dark mode.*

The database is **~95% already there.** Module 1 shipped the `teams` / `team_members`
tables, the full `teams.*` + `members.*` permission catalog, RLS write policies on both
tables, and every helper function this needs. Unlinked **preview routes** (`/members`,
`/teams`, `/teams/[teamId]`) already carry working add/remove/role actions. Module 3 is
therefore mostly **UI + wiring + tests + one small security fix**, not a schema module.

It does **not** build: Chat, Jitsi, Cal.com, notifications, Google Drive, the client CRM,
the invitation workflow, permanent team deletion, or any navigation redesign. Those stay
on the Later-Modules list.

Decisions confirmed with Rommel:

| Question | Answer |
|---|---|
| Where People & Teams are reached from (no nav bar exists — spec §22) | The home **Teams card** links to the Teams area; the Settings card's **Organization** row links to People. A local "People · Teams" tab sits at the top of the area. |
| Home Teams card content (currently fake "Coming soon" rows) | Show the **real 5 teams + member counts**, card links to `/teams`. |
| Permanent team deletion (spec §17) | **Defer entirely.** Archive/restore only; no delete permission, no delete UI. `DELETE` is already revoked DB-wide. Listed under Unfinished Items. |
| People directory route (existing `/members` preview) | **Rename `/members` → `/people`**; build it out there. `/members` becomes a permanent redirect. |

---

## 1. What already exists — reused, not rebuilt

| Asset | Location | Module 3 use |
|---|---|---|
| `teams` (`name` mutable, no unique; `slug` unique per org; `archived_at`) | migration `…000100` | Create/rename/archive/restore with **zero schema change**. Rename writes `name` only; `slug` + `id` stay forever (spec §14). |
| `team_members` join (`team_role` enum `leader`/`member`; `removed_at`; unique `team_id,user_id`) | migration `…000100` | Many-to-many; **many leaders per team already possible** — N rows with `team_role='leader'` (spec §8). |
| RLS write policies: `teams` insert (`teams.create`) / update (`teams.rename` OR `teams.archive`); `team_members` insert+update (`teams.manage_members`) | migration `…000400` | The mutation gate. Not read-only despite Module 2 framing. |
| Permission keys `teams.create/rename/archive/manage_members`, `members.change_role/suspend/remove/invite` — Admin holds all; **Team Leader & Team Member hold none** (spec §11) | migration `…000600` | No new permission keys needed. |
| `has_permission()`, `current_permissions()`, `team_org_id()`, `is_org_member()`, `log_audit()`, `can_manage_member()`, Primary-Admin trigger + `transfer_primary_admin()` | migrations `…000200/000300/000600/20260826*` | Authorization + audit + protection, all SECURITY DEFINER. |
| `lib/members/actions.ts` + `lib/members/team-actions.ts` + `lib/members/errors.ts` (`ActionResult`, `describeActionError`) | `lib/members/` | Reused verbatim. New team-CRUD actions copy the exact pattern: session client, no service-role, RLS/trigger decides, surface only SQLSTATE 42501, `log_audit`, `revalidatePath`, return `ActionResult`. |
| `MemberRow`, `TeamMemberRow`, `AddTeamMember`, `RoleBadge`, `Button` (`min-h-12`), `Field`, `Alert`, `DashboardCard`, `icons.tsx` (`UsersIcon`) | `app/(app)/…`, `components/` | The foundation; productionized, not rebuilt. |
| `tests/policy/fixtures.ts` — `buildWorld` (orgA + orgB, one user per role, **two teams in orgA**), `makeNarrowMember(orgId,label,key)`, `dev_purge_test_data` teardown | `tests/policy/` | Module 3 policy tests plug straight in — the multi-team + cross-org + single-permission cases are already fixtured. |
| `tests/e2e/responsive.spec.ts` harness — `assertNoHorizontalOverflow`, `assertTypeFloor`, 44px + accessible-name checks, `VIEWPORTS × THEMES`, `setTheme` | `tests/e2e/` | Copy for the People/Teams e2e. |
| `scripts/seed-demo-users.mjs` — `demo.admin`, `demo.leader` (+ granted `teams.manage_members`,`members.invite`), `demo.member` (no perms), `demo.suspended`, `demo.invited`, `demo.outsider` | `scripts/` | e2e actors. |

## 2. The one real gap — a coarse permission on `teams` (found; fixed in Phase 1)

`teams_update_with_permission` admits the **whole row** if the caller holds
`teams.rename` **OR** `teams.archive`. So `teams.rename` alone can set `archived_at`
(archive a team it may only rename), and `teams.archive` alone can change `name`. This is
the identical class of bug migration 09 fixed for `org_members`.

**Fix — one new migration**, `supabase/migrations/20260904000100_team_column_permissions.sql`,
modeled line-for-line on `enforce_member_column_permissions()`:

```
enforce_team_column_permissions()  — before update on public.teams, SECURITY DEFINER
  - id / org_id / slug / created_at are immutable for everyone (incl. service role):
    moving or re-identifying a team is corruption, not a permission question.
  - null actor (service role) bypasses the permission checks below (seed scripts, purge).
  - name change        → requires has_permission(org_id,'teams.rename')  else raise 42501
  - archived_at change → requires has_permission(org_id,'teams.archive') else raise 42501
```

RLS stays the coarse first gate; the trigger is the fine-grained second gate. **No other
schema change** — no new tables, columns, enums, or permission keys.

## 3. Data model — Module 3 additions: **none**

Restore = `archived_at = null` through the existing UPDATE policy. Team Leader =
`team_members.team_role='leader'` on N rows. Everything else is queries + UI + the trigger.

## 4. New audit actions (additive)

New `log_audit` calls + `describeAction` map entries in `app/(app)/activity/page.tsx`:
`team.created`, `team.renamed`, `team.archived`, `team.restored`, `team.leader_assigned`,
`team.leader_removed` (the last two from `setTeamMemberRole`, which currently logs
nothing). Also add the already-emitted `primary_admin.transferred` to the label map.

## 5. Server actions — `lib/teams/actions.ts` (NEW)

Same shape as `lib/members/team-actions.ts`. **Zod at the boundary** (spec §26 +
coding-standards, zod 4: `z.uuid()`, team name `z.string().trim().min(1).max(80)`).

- `createTeam(name)` — reads the caller's `org_id` from `getAccessState()` (server-side,
  never the client), inserts `{ org_id, name, slug: slugify(name) }`; on `teams_unique_slug`
  collision, append a short random suffix; `log_audit('team.created')`; `revalidatePath('/teams')`.
- `renameTeam(teamId, name)` — `update({ name })` **only** (never `slug`); `log_audit('team.renamed', {name})`; revalidate `/teams` + `/teams/${teamId}`.
- `archiveTeam(teamId)` / `restoreTeam(teamId)` — `update({ archived_at: now() | null })`;
  `log_audit('team.archived' | 'team.restored')`; revalidate both.
- Extend `setTeamMemberRole` in `lib/members/team-actions.ts` with a `log_audit` line.

## 6. People area — `/people` (renamed from `/members`)

- Move `app/(app)/members/page.tsx` → `app/(app)/people/page.tsx`, `members/MemberRow.tsx` →
  `people/PersonRow.tsx`. `app/(app)/members/page.tsx` becomes a one-line `redirect("/people")`.
- Per active member (spec §2, DoD "People"):
  - **avatar** (`profiles.avatar_url`, `<img alt>` + initials fallback) — NEW `components/PersonAvatar.tsx`
  - name, email (email shown when a name exists) — exists
  - **role** — `<RoleBadge>` (text, not colour alone — spec §25) — exists
  - **account status** — text pill "Active / Suspended / Invited" — exists
  - **teams they belong to** — chips from one grouped query so **each person appears once**
    across many teams (spec §2/§4, DoD "Unique person display") — NEW
- Query `org_members` (active, `removed_at is null`) + `profiles` + `team_members`→`teams`,
  grouped in JS by `user_id` → one row per person with `teams: string[]`.
- Management actions stay, permission-gated exactly as today (`changeMemberRole`,
  `setMemberStatus`, `removeMember` — the last is spec §19, soft delete, keeps history).
- Optional client-side name filter `<input>` (spec §20 — only if straightforward).
- `← Home` link + a "People · Teams" segmented control (`components/SectionTabs.tsx`,
  `aria-current` on the active one — a local tab, not a nav bar, spec §22).

## 7. Teams area — `/teams` + `/teams/[teamId]` (productionized)

`app/(app)/teams/page.tsx`:
- Active teams — per team: name, **member count**, **team leader(s)** (names of
  `team_role='leader'` rows, or "No leader assigned"), **Active** status text (spec §3).
- **Create team** — `<form>` + one `Field` + submit, rendered only if
  `permissions.includes("teams.create")`; calls `createTeam`. No leader at creation (spec §13).
  New client component `app/(app)/teams/CreateTeam.tsx`.
- **Archived teams** — collapsible "Archived (N)" section with a **Restore** button per
  team, shown if `teams.archive`. Archived teams absent from the main list (spec §15/§16).
- Optional client-side team filter (spec §21).

`app/(app)/teams/[teamId]/page.tsx`:
- Add **Rename** (inline `Field` + Save) — `teams.rename`. Add **Archive** / **Restore** —
  `teams.archive`. New client component `app/(app)/teams/[teamId]/TeamAdminControls.tsx`.
- Keep the add-existing-member picker (spec §5), remove-from-team (spec §6 — soft delete;
  person stays in the org and other teams), "Make leader / Make member" toggle (spec §7/§8).
- Fix `<select>` in `TeamMemberRow` / `AddTeamMember` from `min-h-10` → `min-h-11` (spec §25).

## 8. Wiring into the no-nav home

- `app/(app)/page.tsx` — **Teams card**: replace the hard-coded `TEAM_SECTIONS` array with
  a real query (active teams + member counts for the caller's org), render up to 4 rows
  (`name` / `N members`), add `action={{ href: "/teams", label: "Manage" }}`. Card shape,
  `sm:h-80` size and grid untouched — only the data source changes.
- `app/(app)/settings/page.tsx` — the "Organization" row gets a `<Link href="/people">`.
- `app/(app)/layout.tsx` — **no change** (no nav — spec §22).

## 9. Responsive / theme / accessibility (spec §23–25)

- All new UI uses **existing tokens only** — no new `--color-*`, so
  `tests/design/contrast.test.ts` needs no change.
- Long names **wrap**, not truncate, in the People/Teams lists (spec §23) — `break-words`
  + `min-w-0` on flex children.
- Every enabled control ≥ 44×44 (Button is `min-h-12`; `<select>`s and inline links → `min-h-11`).
- Role and status as **text** (RoleBadge, status pill), never colour alone (spec §25).
- Keyboard reachable; `aria-current` on the active tab; `role="alert"` on action errors.

## 10. What Module 3 will NOT build

Chat / Call placeholders only, no functionality (spec §28) · no Jitsi / meetings (§29) ·
no invitation workflow — invite-by-email / invite-link (§30; architecture stays
compatible) · **no permanent team deletion** (§17 — deferred) · no 6th nav item or nav
redesign (§22) · no payroll / evaluations / time tracking / HR / org charts / statistics
(§31) · no Global Search (§20/§21 — only local client-side filters). Anything requested
mid-build that lands here goes into `LATER-MODULES.md` with a date.

## 11. Build sequence

| Phase | Work | Done when |
|---|---|---|
| **0** | Commit `MODULE-3-PLAN.md`; transcribe the spec to `docs/MODULE-3-SPEC.md`; update `LATER-MODULES.md` + `README.md` scope line | Files in repo |
| **1** | Migration `20260904000100_team_column_permissions.sql` + new `supabase/verify.sql` arms | Applies to a fresh DB; `verify.sql` all PASS |
| **2** | `tests/policy/teams.test.ts` written **first** — the paired coarse-permission tests FAIL before the trigger, PASS after | Suite green; every negative test re-reads the row |
| **3** | `lib/teams/actions.ts` (create/rename/archive/restore) + `setTeamMemberRole` audit; Zod at the boundary | `typecheck` clean; each returns `ActionResult` |
| **4** | `/people` (rename + avatar + team chips + one-row-per-person + filter); `/members` → redirect; `SectionTabs` | People DoD rows satisfied |
| **5** | `/teams` list (count/leader/status + Create + Archived/Restore) and `/teams/[teamId]` (Rename + Archive) | Teams DoD rows satisfied |
| **6** | Wiring — home Teams card → real teams + "Manage"; Settings "Organization" → `/people` | Reachable with no nav change |
| **7** | Responsive / theme / a11y / target-size fixes | 375/768/1440 × light/dark clean; contrast test unchanged & green |
| **8** | `tests/e2e/people-teams.spec.ts` + update `tests/e2e/dashboard.spec.ts`; extend the dev seed (one demo person on 3 teams, one team archived — dev-only, idempotent, not a migration) | e2e green |
| **9** | Screenshot evidence: People, Teams, multi-team membership, Team Leader, archived team, desktop/tablet/phone, light/dark | 10 screenshots in `screenshots/` |
| **10** | Fix → full regression (`typecheck`, `lint`, `build`, `npm test`, `npm run test:e2e`) → write `docs/MODULE-3-COMPLETION-REPORT.md` in the spec §34 format | 24/24 report rows PASS, zero known failures |

Existing tests this changes (`tests/e2e/dashboard.spec.ts`) are **updated, never deleted**.

## 12. How each Definition-of-Done item is proven (spec §32)

| DoD item | Proof |
|---|---|
| People area loads / active members / **each person once** / name / email / role / status / team membership | e2e: `/people` renders; a person on 3 teams appears exactly once with role text, status text, 3 team chips |
| Active teams / name / member count / Team Leader / archived status | e2e: `/teams` shows each; a seeded archived team is absent from the active list, present under "Archived" with Restore |
| One person in multiple teams / no duplicate account / remove from one team keeps the others / memberships keyed to the same user ID | policy: add `teamMember` to two teams → 2 `team_members` rows, 1 `org_members` row, same `user_id`; remove from one → still on the other |
| Create / rename / add member / remove member / assign & remove Team Leader / archive / archived hidden from active list / restore | policy: each `teams.*` permission succeeds for a holder, fails for a `team_member`; e2e: full click-through as `demo.admin` |
| Primary Admin can do all; Administrator / Team Leader permissions enforced; Team Member cannot; **backend rejects unauthorized requests** | policy: attack every action with a real low-priv token; `makeNarrowMember` proves Team Leader gets only the explicitly granted permission (spec §11); the coarse-policy trigger proven by the paired rename-vs-archive tests |
| Primary Admin protection still holds after Team/People changes | policy: re-run the 3 core Horace checks after team mutations in the same suite |
| Historical preservation — remove-from-team, archive, rename don't destroy history | policy: after `removeTeamMember` the row still exists with `removed_at`; after `archiveTeam` all `team_members` survive; after `renameTeam` the `id` + members unchanged |
| Organization isolation | policy: `orgBMember` reads zero orgA teams/members; insert into orgA team → error; row count unchanged |
| Desktop 1440 / tablet 768 / phone 375 / long names don't break / no horizontal overflow | e2e: `assertNoHorizontalOverflow` + a deliberately long fixture name that wraps |
| Light / dark / contrast checks | e2e screenshots both themes; `tests/design/contrast.test.ts` re-run (unchanged) |
| Keyboard nav / accessible names / 44×44 targets / role & status without colour | e2e: accessible-name + target-size loops; role via `RoleBadge` text, status via text pill |

## 13. Files

**New:** `MODULE-3-PLAN.md`, `docs/MODULE-3-SPEC.md`, `docs/MODULE-3-COMPLETION-REPORT.md`,
`supabase/migrations/20260904000100_team_column_permissions.sql`, `lib/teams/actions.ts`,
`app/(app)/people/page.tsx`, `app/(app)/people/PersonRow.tsx`,
`app/(app)/teams/CreateTeam.tsx`, `app/(app)/teams/[teamId]/TeamAdminControls.tsx`,
`components/PersonAvatar.tsx`, `components/SectionTabs.tsx`, `tests/policy/teams.test.ts`,
`tests/e2e/people-teams.spec.ts`.

**Modified (surgical, additive):** `app/(app)/members/page.tsx` (→ redirect),
`app/(app)/teams/page.tsx`, `app/(app)/teams/[teamId]/page.tsx`,
`app/(app)/teams/[teamId]/TeamMemberRow.tsx` + `AddTeamMember.tsx` (`min-h`),
`lib/members/team-actions.ts` (audit line), `app/(app)/activity/page.tsx` (`describeAction`),
`app/(app)/page.tsx` (Teams card data source only), `app/(app)/settings/page.tsx`,
`supabase/verify.sql`, the dev seed, `tests/e2e/dashboard.spec.ts`, `LATER-MODULES.md`,
`README.md`.

**Not touched:** `app/(app)/layout.tsx`, `app/globals.css`, `tests/design/contrast.test.ts`,
every Module 1/2 migration (forward-only), auth, dashboard queries/components.

## 14. Known risks

| Risk | Handling |
|---|---|
| The coarse `teams` UPDATE policy is a real live gap | Fixed by the column trigger in Phase 1; proven by paired negative tests in Phase 2 before anything else is built |
| A rename regenerates `slug` and hits `teams_unique_slug` | `renameTeam` never writes `slug`; the row keeps its first slug + id forever (spec §14) |
| `/members` → `/people` breaks a bookmark or a test | `/members` becomes a permanent `redirect("/people")`; nothing else links it |
| Editing `app/(app)/page.tsx` risks the card redesign | Only the Teams card's *data source* changes; shape, `sm:h-80`, grid untouched; `dashboard.spec.ts` updated the same phase |
| Multi-leader UI implies "exactly one leader" | Toggle is per-membership-row; the list shows *all* leaders; a policy test seeds two leaders on one team and asserts both render |
| A long real name breaks 375px | Names wrap (`break-words` + `min-w-0`), asserted with a long fixture name |

## 15. Immediate next actions (after approval)

1. Create the column-permission migration + verify.sql arms.
2. Write `tests/policy/teams.test.ts` first, watch the coarse-permission tests fail, then fix.
3. Build `lib/teams/actions.ts`, then `/people`, then `/teams`, then the home wiring.
4. Responsive / a11y pass; e2e; screenshots.
5. Fix → retest everything → write `docs/MODULE-3-COMPLETION-REPORT.md` in the Section 34 format.

---

**Builder:** Rommel · **Plan status:** approved, build in progress
