# Module 1 — Completion Report

**Builder:** Rommel · **Approver:** Horace
**Module:** 1 — Foundation, Organization, and Login
**Status:** IN PROGRESS — results are recorded here as they happen, not reconstructed at the end.

> Every row is filled in with the real observed result. A row that fails stays FAIL until it is
> fixed and retested, and the fix is noted. Nothing is marked passed on theory.

---

## 1. Build phase log

| Phase | Work | Result | Date | Notes |
|---|---|---|---|---|
| 0 | Separation & setup | PASS | 2026-08-24 | Clean repo, separated from personal portfolio; `.gitignore` covers `.env*` and predates the first `git add`; `git log --all -- .env*` returns nothing |
| 1 | App skeleton | PASS | 2026-08-24 | Next.js 16.3.2 + React 19 + TS 6 + Tailwind 4. `typecheck` clean, `lint` clean, production build succeeds, dev server returns HTTP 200 at `localhost:3000`. Env validation proven by 4 cases (see §1a). Design tokens defined for light and dark from this commit |
| 2 | Database first | PASS | 2026-08-25 | Applied to the live Supabase project. `verify.sql` returns **17 of 17 PASS**: 10 tables, 3 enums, RLS on every table, 14 SECURITY DEFINER functions, both auth triggers, the one-Primary-Admin index, the protection trigger, DELETE revoked, app_config unreadable, org + 5 teams + 12 permissions seeded, Read Aloud hidden, Team Leader with no defaults |
| 3 | Security proofs | | | |
| 4 | Auth wiring | | | |
| 5 | Interface | | | |
| 6 | Responsive & theme | | | |
| 7 | Full checklist run | | | |
| 8 | Fix → retest | | | |

### 1a. Phase 1 evidence — environment validation

`lib/env.ts` was executed directly against four inputs. These are observed results, not assertions
about intent.

| Case | Input | Expected | Observed | Result |
|---|---|---|---|---|
| A | No Supabase env vars set | Refuse to start, name the missing keys | Threw, listing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` | PASS |
| B | `URL="not-a-url"`, key `"short"` | Refuse, name both faults | Threw, reported malformed URL and truncated key | PASS |
| C | Valid URL + valid-length key | Accept, default `NEXT_PUBLIC_SITE_URL` | Accepted; site URL defaulted to `http://localhost:3000` | PASS |
| D | `serverEnv()` called with `window` defined | Refuse — never expose the service-role key to the browser | Threw: "serverEnv() was called in the browser." | PASS |

### 1b. Phase 1 evidence — secret hygiene

| Check | Observed | Result |
|---|---|---|
| `git check-ignore -v .env.local` | Matched `.gitignore:18` (`.env*.local`) | PASS |
| `git log --all -- .env*` | Empty — no env file has ever been committed | PASS |
| Env files visible to Git | Only `.env.example`, which holds placeholders and an empty service-role value | PASS |

### 1c. Phase 2 evidence — schema authored (not yet applied)

**Status: incomplete.** The SQL is written and syntax-verified; it has not touched a
database. Phase 2 is not done until the migrations apply to a real Supabase project and
`supabase/verify.sql` returns PASS on every row.

| Check | Observed | Result |
|---|---|---|
| All 9 SQL files parse as valid PostgreSQL | Parsed with `pgsql-parser` (real Postgres grammar) — 9/9 clean | PASS |
| Migrations apply to the Supabase project | Applied via the SQL Editor, no errors | PASS |
| Tables created | 10 found | PASS |
| Enums created | 3 found | PASS |
| RLS enabled on every table | 0 tables without RLS | PASS |
| Helper functions are SECURITY DEFINER | 14 found | PASS |
| One-Primary-Admin partial unique index | `org_members_one_primary_admin` present | PASS |
| Primary Admin protection trigger | `org_members_protect_primary_admin` present | PASS |
| `auth.users` triggers (insert + verification) | 2 found | PASS |
| DELETE revoked from anon/authenticated | 0 tables still grant DELETE | PASS |
| `app_config` unreadable by the application | 0 privileges granted | PASS |
| Organization seeded | Robots Helper | PASS |
| Teams seeded | 5 found | PASS |
| Permission catalog seeded | 12 found | PASS |
| Read Aloud is hidden | `hidden = true` | PASS |
| Team Leader has no default permissions | 0 defaults | PASS |
| Administrator lacks org settings and Read Aloud | 0 and 0 | PASS |
| Primary Admin email configured | set to `mike.robotshelper@gmail.com` | PASS |

**17 of 17 PASS.** Note this proves the schema is *shaped* correctly. It does not prove
the rules *hold* under attack — that is Phase 3, with real signed-in users.

**Three defects found and fixed during review, before any of it ran:**

| # | Defect | Why it mattered | Fix |
|---|---|---|---|
| 1 | `check` used as a column alias in `verify.sql` | Reserved word in Postgres — the script would have failed to run at all | Renamed to `check_name`. Caught by the parser, not by eye |
| 2 | `log_audit()` did not verify the caller belongs to the organization it writes to | The function is `SECURITY DEFINER`, so it bypasses the audit table's RLS. Any authenticated user could have injected entries into any organization's log | Added an `is_org_member()` check for signed-in callers; the null-actor path stays open for server-side triggers |
| 3 | `REVOKE EXECUTE ... FROM anon, authenticated` on internal functions | Postgres grants EXECUTE to `PUBLIC` by default, and `PUBLIC` is not the same as naming those two roles — the revokes would have silently done nothing, leaving `log_audit()` reachable by `anon` | Revoke from `PUBLIC` first, then grant back only what the app needs |

Also applied: column-level `UPDATE` grants on `profiles`, so a user can edit their own
name and avatar but not their `email` — RLS cannot restrict columns, and the bootstrap
matches on that address.

## 2. Definition of Done

### Authentication
| # | Item | Result | Evidence |
|---|---|---|---|
| | | | |

### Organization
| # | Item | Result | Evidence |
|---|---|---|---|
| | | | |

### Roles
| # | Item | Result | Evidence |
|---|---|---|---|
| | | | |

### Primary Admin security
_Proven by direct API attack tests using an Administrator's own token — rejected by the database, not by the UI._

| # | Item | Result | Evidence |
|---|---|---|---|
| | | | |

### Account state
| # | Item | Result | Evidence |
|---|---|---|---|
| | | | |

### Responsive (375 / 768 / 1440)
| # | Item | Result | Evidence |
|---|---|---|---|
| | | | |

### Theme (light / dark)
| # | Item | Result | Evidence |
|---|---|---|---|
| | | | |

### Security
| # | Item | Result | Evidence |
|---|---|---|---|
| | | | |

## 3. Failures found and fixed

| # | What failed | Fix | Retest result |
|---|---|---|---|
| | | | |

## 4. Known gaps carried forward

| Item | Why it is not in Module 1 | Where it lives now |
|---|---|---|
| | | `LATER-MODULES.md` |

## 5. Disclosures

- **IDE substitution (plan §1.4):** built in Claude Code inside VS Code rather than Google
  Antigravity. Output is plain Next.js + TypeScript in Git and opens in Antigravity unchanged.
- _(add any other deviation from the specification here)_

## 6. Screenshots

_Playwright captures: desktop / tablet / phone × light / dark._
