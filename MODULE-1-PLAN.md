# Robots Helper — Module 1 Build Plan
**Foundation, Organization, and Login**

Builder: Rommel · Primary Admin / Approver: Horace · Plan date: 2026-08-24
Status: **PLAN ONLY — no code written yet, pending review**

---

## 0. What Module 1 actually is

One sentence: *a real user can sign in to Robots Helper two different ways, land inside a secure authenticated shell, and the database underneath already knows about organizations, teams, roles, permissions and account states — enforced by the server, not by hidden buttons.*

Everything else (chat, meetings, Jitsi, Cal.com, Drive, notifications, dashboard, pipeline, search, TTS interface) is explicitly out of scope and goes on the Later-Modules list.

The governing rule for the whole project:
**Build → Test → Fix → Retest → Pass → Approve → Next Module**

---

## 1. Blockers and decisions needed from Horace

These are listed first because three of them change what I build.

### 1.1 BLOCKER — the current folder is inside the wrong Git repository

`MEET APP/` sits inside a Git repo whose root is `C:\Users\romme` and whose remote is `rmtaiautomation-ai/MyPERSONALPortfolio.git`. If we build here, Robots Helper source code (and potentially `.env.local`) becomes part of a personal portfolio repository.

**Fix (first action of the build):** create a clean sibling folder, `git init` it fresh, and connect it to a brand-new **private** GitHub repo named `robots-helper`, per Step 2 of the spec. Nothing gets built until that separation exists.

### 1.2 Account ownership — company-owned repo, Rommel as collaborator

**Decided.** The private `robots-helper` repository is created under the **company GitHub account** from the very first commit, and **Rommel's existing personal GitHub account is added as a collaborator with write access**. Rommel then works from his own machine, signed in as himself, pushing straight to the company repo. No account switching, and no migration later — because the company owns it from day one.

This is the best of both: the ownership question is settled permanently at zero ongoing cost to the person doing the work.

**Setup — done once, by whoever holds the company account:**

1. From the company account, create the private repo `robots-helper` (initialize with a README, per Step 2 of the spec).
2. **Settings → Collaborators → Add people** → Rommel's personal GitHub username. If the company GitHub is an *organization* rather than a personal account, add him to the org and grant **Write** on the repo instead.
3. Rommel accepts the invitation from his personal account.
4. Done. The company account is not needed again for day-to-day work.

Notes:
- **No cost.** GitHub Free allows unlimited collaborators on private repositories.
- **No credential changes on Rommel's machine.** His existing SSH key or credential helper already authenticates him; the repo is simply one more remote he has access to.
- **Commit attribution** stays under Rommel's own name and email, which is accurate — he wrote the commits. If the company prefers commits attributed to a company address, set it **per-repo** (`git config user.email …` inside the project folder), never globally.
- **Direct pushes to `main` are fine** for a solo builder in Module 1. If branch protection is added later, the flow becomes push-a-branch and open a PR — same repo, no ownership change.

**Supabase and Google Cloud** follow the same principle where possible: create them under the company account and add Rommel as a member. If a free-tier seat limit blocks that, the fallback is that the company account owns the project and Rommel holds the keys — access without ownership, which is still the correct split. Neither service is hard to move regardless:

| Service | Cost to move later | Method |
|---|---|---|
| **Supabase** | Low, because it is reproducible | Create a fresh project under the company account, run the migrations, run the seed. Roughly fifteen minutes. The dev database contains only test fixtures, so nothing is lost. |
| **Google Cloud** (OAuth only) | Low, but do it before the Module 1 demo | Recreate the project and OAuth client, update the redirect URL and the Supabase provider settings. It is a client ID and a secret, not a system. The reason to do it early: the OAuth consent screen displays the owning project's name, and Horace should not see a personal project name on the screen where he approves Module 1. |

**The one thing no migration can fix: secrets in Git history.** Moving or transferring a repo carries the history *and every mistake in it*. A committed `.env.local` or a pasted service-role key stays in the log forever and has to be treated as leaked and rotated. So from commit #1, non-negotiably: repo is **private**, `.gitignore` covers `.env*` **before** the first `git add`, and the service-role key never touches a file that Git can see.

**What I need to know at Phase 0:** does the company use **Google Workspace** for its email? That changes the OAuth setup — see 1.3.

### 1.3 DECISION — Google sign-in requires a Google Cloud project

The spec says (2A) *"Do not create a Google Cloud project or turn on Google Cloud billing just to build Module 1."* But Section 4 and the Definition of Done both require **Google Sign-In**, and Google OAuth credentials (Client ID + Secret for the Supabase provider) can only be issued from a Google Cloud project with an OAuth consent screen.

**Recommendation:** create a Google Cloud project **under the company account (see 1.2) with billing left OFF**. OAuth client credentials are free and require no billing account. This honours the intent of the rule (no paid Google services, no Cloud Run / Kubernetes) while unblocking a required feature. *Needs a yes from Horace before I create it.*

**One setup detail that depends on the company's email setup.** The OAuth consent screen has to be either Internal or External:

- **If the company uses Google Workspace** — set the consent screen to **Internal**. Only company Workspace accounts can then sign in with Google, which lines up neatly with Section 5's invitation-only requirement and needs no Google verification review.
- **If it does not** — the screen must be **External**. While in Testing status only explicitly listed test users can sign in (Google caps that list), which is fine for Module 1 but becomes a real task before launch: publishing an External app can require Google's verification review. *This is a known future cost in time, and it is why I need the Workspace answer early rather than at launch.*

### 1.4 DECISION — IDE substitution (Antigravity vs Claude Code)

The spec names **Google Antigravity IDE** as the primary AI-assisted environment. I am currently working in **Claude Code inside VS Code**. The spec's actual requirement (2A) is "an AI-assisted coding workflow, not a pure no-code builder... a real codebase, version control, and the ability to run and test the application" — which Claude Code satisfies identically. The output is plain Next.js + TypeScript in Git, so it opens in Antigravity at any time with zero conversion.

**Recommendation:** proceed in Claude Code, keep Antigravity installed and open it periodically. This is a tooling detail with no effect on the deliverable, so it is not treated as a blocker — but it **is** disclosed to Horace in the Completion Report as a one-line note, since he named the tool by name in the specification.

### 1.5 Information needed before the Primary Admin can be seeded

- **Horace's email address** (the one he will actually sign in with) — required to seed Primary Admin server-side.
- **Horace's display name** as it should appear in the app.
- Whether Horace will sign in with **Google, email/password, or both**.

### 1.6 Smaller confirmations

| # | Question | My default if no answer |
|---|---|---|
| a | Is there a public "Sign Up" form on the login page? | **No.** Sign-in only. Invitation-only org (Section 5). See 1.7. |
| b | May the dev database contain one throwaway second organization? | **Yes** — it is the only way to prove "Users cannot access another organization's records" (DoD, Security). Named `ZZ_ISOLATION_TEST_ORG`, dev seed only, never in production. |
| c | Final team list to seed | The 5 from Section 1, with Construction Matchmaking marked rename-able. Stored as data, renameable/archivable from day one. |
| d | Where does the dev build get deployed? | **Local only for Module 1.** Vercel's free Hobby tier is non-commercial under its terms, so I will not put a business app there without a decision. Nothing in the architecture depends on the host. |

### 1.7 Resolving the one real contradiction in the spec

Section 5 says invitation-only, no random public members. The Definition of Done says a new authorized user must be able to sign in with email/password. Both are satisfiable:

> **Authentication ≠ membership.** Anyone can *authenticate* against Supabase Auth. Only a user with an `org_members` row for Robots Helper gets *into the app*. Everyone else lands on a polite "No access — your account is not yet part of Robots Helper" screen, and RLS returns them zero rows regardless of what they call.

That is the design, and it is also what makes the Invited/Pending state meaningful later.

---

## 2. Technical foundation (locked to the spec)

| Layer | Choice | Why / cost |
|---|---|---|
| Frontend | Next.js (App Router) + React + TypeScript | Named in spec |
| Styling | Tailwind CSS + CSS custom-property design tokens | Free, no runtime, clean light/dark |
| Auth / DB / Backend | Supabase — Postgres, Auth, Row Level Security | Named in spec. Free plan |
| Session handling | `@supabase/ssr` cookie sessions + Next.js middleware | Server-verified sessions, not localStorage |
| Migrations | Supabase CLI, versioned SQL in `supabase/migrations/` | Free, reviewable in Git, reproducible |
| E2E tests + evidence | Playwright | Free. Runs the login flows and auto-captures the desktop / tablet / phone × light / dark screenshots the Completion Report asks for |
| Unit / policy tests | Vitest | Free |
| Hosting | Deferred (see 1.6d) | No paid service in Module 1 |

**Portability guarantee:** all data access goes through a thin `lib/` layer, all secrets come from environment variables, and nothing is coupled to a specific host. Moving hosts later is a redeploy, not a rebuild.

**PWA:** not built in Module 1, but nothing in the structure blocks it (App Router + `app/manifest.ts` later; no blocking service-worker decisions made now).

---

## 3. Data model (Step 7 — database before interface)

Every relationship uses **UUIDs**. No name or email is ever a foreign key.

```
organizations ──┬── org_members ──── profiles ──── auth.users
                │        │
                │        └── member_permissions ── permissions
                ├── teams ──── team_members ──── profiles
                └── audit_log

role_permissions ── permissions
app_config    (primary-admin bootstrap seed)
```

### Tables

| Table | Purpose | Key columns |
|---|---|---|
| `organizations` | Robots Helper itself | `id`, `name`, `slug`, `created_at`, `archived_at` |
| `profiles` | 1:1 with `auth.users` | `id` (= auth.users.id), `full_name`, `email`, `avatar_url`, `created_at`, `last_seen_at` |
| `org_members` | Who belongs to the org, at what role and status | `id`, `org_id`, `user_id`, `role`, `status`, `joined_at`, `disabled_at`, `removed_at`, **unique(org_id, user_id)** |
| `teams` | Teams as *data*, never hard-coded | `id`, `org_id`, `name`, `slug`, `description`, `created_at`, `archived_at` |
| `team_members` | A user in zero, one, or many teams | `id`, `team_id`, `user_id`, `team_role`, `joined_at`, `removed_at`, **unique(team_id, user_id)** |
| `permissions` | Catalog of permission keys | `key` (e.g. `accessibility.read_aloud`), `description` |
| `role_permissions` | Default grants per role | `role`, `permission_key` |
| `member_permissions` | Per-user grants / revokes — this is what makes "a Team Leader receives *only* the permissions specifically granted to them" true | `org_member_id`, `permission_key`, `granted`, `granted_by`, `granted_at` |
| `app_config` | Seeds the designated Primary Admin email server-side | `key`, `value` |
| `audit_log` | Append-only record of privileged actions | `id`, `org_id`, `actor_user_id`, `action`, `target_type`, `target_id`, `metadata`, `created_at` |

### Enums

- `org_role`: `primary_admin` · `administrator` · `team_leader` · `team_member`
- `member_status`: `active` · `invited` · `suspended`
- `team_role`: `leader` · `member`

### Rules baked into the database

1. **One Primary Admin per org** — partial unique index on `org_members(org_id) WHERE role = 'primary_admin'`.
2. **Primary Admin is untouchable by anyone else** — a `BEFORE UPDATE OR DELETE` trigger on `org_members` raises an exception when the target row is the Primary Admin and the actor is not the Primary Admin themself. It fires no matter who calls it: from the app, from a raw API call, from anywhere. Not a hidden button.
3. **Transfer of control is explicit** — a single `SECURITY DEFINER` function `transfer_primary_admin(target_user)` that only the sitting Primary Admin can execute.
4. **No hard deletes of business records** — `DELETE` privilege is revoked from the `authenticated` role on business tables; removal sets `removed_at` / `archived_at`. Historical records (messages, meetings, notes, files in later modules) therefore survive a member's removal by construction.
5. **RLS on every table**, using `SECURITY DEFINER` helper functions (`is_org_member()`, `current_org_role()`, `has_permission()`) so policies never recurse.
6. **Disabled = actually locked out**, enforced in two places: RLS returns zero rows for a non-`active` member, *and* middleware redirects them to an "Account disabled" screen. Their `profiles` and `org_members` rows remain intact.
7. **TTS permission exists but is invisible** — `accessibility.read_aloud` is granted to the Primary Admin only, and is never returned in a non-holder's permission set, so there is no grayed-out control and no org-wide setting to discover.

---

## 4. Authentication design (Step 8)

- **Google sign-in** via the Supabase Google provider (OAuth code flow, server-side exchange).
- **Email/password sign-in** via Supabase Auth.
- **One identity per person.** `profiles.id` is `auth.users.id`; a database trigger (`handle_new_user`) creates exactly one profile per auth user. Supabase's identity-linking behaviour for a matching **verified** email will be configured and then *proven by test* — sign up with email/password, then sign in with Google on the same address, then assert one `profiles` row and one `org_members` row. I will not mark this item passed on theory.
- **Sessions** are cookie-based and refreshed in middleware. A signed-out user's cookies are cleared and RLS rejects them at the data layer too, so "signed out" means signed out for data as well as for pages.
- **Force-expire hooks:** the architecture leaves room for an admin to revoke another user's sessions later (Supabase admin sign-out + `disabled_at` gate). The admin UI is *not* built now.
- **2FA:** Supabase MFA (TOTP) is available on the free plan. Module 1 builds the *structure* — the role knows it requires MFA, the schema carries the flag — and the plan documents exactly what remains (enrolment UI, AAL2 step-up check in middleware, recovery codes). Per Section 8 I will **not** mark 2FA complete just because a button exists.

### Seeding Horace safely (Step 9)

No client flag, no manual dashboard click, no hard-coded UUID:

1. A migration seeds `app_config('primary_admin_email', '<Horace>')` and creates the Robots Helper organization.
2. The `handle_new_user` trigger, running server-side with elevated rights, checks the new user's **verified** email against that config value. On a match it creates the `org_members` row with `role = 'primary_admin'`.
3. From that moment the protection trigger (Rule 2 above) locks the row.

---

## 5. Interface — the smallest thing that proves the foundation (Step 10)

Build only these. **No dashboard** — that is Module 2.

1. **Login** — Google button, email/password form, real error states for wrong password, unknown user, disabled account, not-a-member.
2. **Authenticated app shell** — header, org name, nothing else pretending to be a feature.
3. **Account / profile indicator** — name, email, role badge.
4. **Sign Out.**
5. **Authorization / error states** — No access, Account disabled, Pending invitation, 404, 500.

**Design rules from Section 14, applied as tokens not opinions:** large readable text (16px floor, generous line-height), high contrast (target WCAG AA and verify), generous spacing, clear buttons, one icon set, zero decoration.

**Responsive from the first commit** (Section 13): mobile-first, tested at 375 / 768 / 1440.
**Light and dark** via a `data-theme` token layer that follows the OS by default with an explicit toggle — both defined properly so neither mode is an afterthought.

---

## 6. Build sequence — small, testable steps

| Phase | Work | Done when |
|---|---|---|
| **0. Separation & setup** | New folder, fresh `git init`, **private** `robots-helper` repo under Rommel's GitHub (or company-owned with Rommel as collaborator — see 1.2), `.gitignore` covering `.env*` **before** the first `git add`, Supabase free project, keys in `.env.local` only | Repo is private and clean; `git log` has an initial commit; `git log --all -- .env*` returns nothing |
| **1. App skeleton** | Next.js + TS + Tailwind, folder structure, env validation, runs at `localhost:3000` | Dev server runs; typecheck and lint pass |
| **2. Database first** (Step 7) | All tables, enums, indexes, helper functions, triggers, RLS policies as versioned migrations; seed org + 5 teams + permission catalog | Migrations apply from empty; seed produces the expected rows |
| **3. Security proofs** | Policy tests: anon sees nothing; a member of Org A sees nothing of Org B; a team member cannot perform an admin action; an administrator cannot demote / disable / remove the Primary Admin; hard delete rejected | Every negative test *fails to do the bad thing* |
| **4. Auth wiring** | Supabase SSR client, middleware, protected routes, Google provider, email/password, sign-out, identity-linking proof | Both sign-in paths reach the shell; one identity per email |
| **5. Interface** | Login, shell, profile indicator, sign out, all error states | Every state reachable and readable |
| **6. Responsive & theme** | Breakpoints, tokens, contrast check | No layout break at 375px; both themes legible |
| **7. Full checklist run** (Step 12) | All Definition-of-Done items, success **and** failure cases, Playwright screenshots as evidence | Every item has a recorded PASS or FAIL |
| **8. Fix → Retest** (Step 13) | Fix each failure, retest, document | Zero known failures carried forward |
| **9. Commit & report** (Steps 14–15) | Commit `module-1-foundation-complete`, push to the private repo, fill in the Section 20 report | Report handed to Horace with real results, not optimistic ones |

Scope guard: if anything from Section 18 tries to sneak in, it goes on `LATER-MODULES.md` instead.

---

## 7. How each Definition-of-Done item gets proven

| Group | Method |
|---|---|
| Authentication (6 items) | Playwright E2E against a real Supabase project, plus DB assertions on identity |
| Organization (5 items) | SQL assertions + a multi-team fixture user + cross-org isolation test |
| Roles (6 items) | One seeded test user per role; automated policy tests per role |
| Primary Admin Security (5 items) | **Direct API attack tests** — an Administrator's own token calling the API directly to remove / demote / disable Horace; each must be rejected by the database, not the UI |
| Account State (4 items) | Disable a user, attempt sign-in, confirm the block *and* confirm the records still exist |
| Responsive (4 items) | Playwright at 375 / 768 / 1440 with screenshots attached |
| Theme (4 items) | Both modes screenshotted; contrast ratios measured |
| Security (4 items) | Unauthenticated route access, raw API calls with a low-privilege token, cross-org reads |

The Completion Report template gets created in the repo up front, so results are recorded as they happen rather than reconstructed at the end.

---

## 8. What I will NOT build in Module 1

Chat · voice messages · voice transcription · Read Aloud interface · Jitsi · Cal.com · client records · client pipeline · notifications · Google Drive · meeting recording · global search · follow-up system · message reactions · team invitations UI · full admin settings · dashboard widgets · **the Dashboard itself**.

Permission *architecture* for TTS and 2FA is built. The *features* are not.

---

## 9. Known risks

| Risk | Handling |
|---|---|
| Supabase free projects pause after about a week idle | Fine for dev; noted for the pre-launch decision |
| RLS policy recursion (a classic Supabase trap) | Avoided by design with `SECURITY DEFINER` helper functions |
| Identity linking may not behave as assumed | Treated as a test to pass, not an assumption |
| Free-tier hosting terms | Deferred out of Module 1; nothing depends on the host |
| Scope creep from later modules | `LATER-MODULES.md` plus the Section 18 list as a hard gate |

---

## 10. Immediate next actions (after approval)

1. Horace answers §1.3 (Google Cloud project, billing off) and §1.5 (his sign-in email, display name, sign-in method).
2. From the **company** GitHub account: create the private `robots-helper` repo and add Rommel's personal GitHub username as a collaborator with write access (§1.2). Rommel accepts the invite. One-time, five minutes.
3. Create the Supabase free project and — pending Horace's yes — the Google Cloud project with billing off, under the company account where seat limits allow. Confirm whether the company uses Google Workspace, since that changes the OAuth consent screen setup (§1.3).
4. I create the clean local folder, `git init` it, write `.gitignore` **before** the first `git add`, and wire it to the repo. Keys go into `.env.local` only.
5. Phase 1 starts — and not before.
