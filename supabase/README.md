# Database — how to run it

Everything here is versioned SQL. The database is defined by these files, never by
clicking around the Supabase dashboard. If a change isn't in a file here, it doesn't exist.

## The short version

1. Open your Supabase project → **SQL Editor** → **New query**
2. Paste all of **`RUN-IN-SQL-EDITOR.sql`** → **Run**
3. Paste all of **`verify.sql`** → **Run**. Every row must say `PASS`.
4. Set the Primary Admin email (see below).

That's it. Steps 1–3 take about a minute.

## What each file is

| File | Purpose |
|---|---|
| `RUN-IN-SQL-EDITOR.sql` | **Generated.** All six migrations concatenated in order. This is the copy-paste file. |
| `verify.sql` | Checks the schema landed correctly. Run after the schema. Every row must be `PASS`. |
| `migrations/` | The real source of truth — six numbered files, applied in filename order. |
| `seed/dev_isolation_org.sql` | Dev fixture only. A second throwaway org used to prove cross-org isolation. **Never run against production.** |
| `seed/dev_teardown_helper.sql` | Dev fixture only. Lets policy tests clean up their own throwaway orgs, including Module 2 rows. **Never run against production.** |
| `seed/module2_sample.sql` | Dev fixture only. Sample meetings/bookings/chats/follow-ups/notifications for the demo accounts, so the Dashboard has something to show. **Never run against production.** |

`RUN-IN-SQL-EDITOR.sql` is generated from `migrations/`. Edit the migrations, then
regenerate — never edit the combined file directly, or the two copies drift apart.

## Migration order

| # | File | What it does |
|---|---|---|
| 01 | `enums_and_core_tables.sql` | 3 enums, 10 tables, indexes, the one-Primary-Admin unique index |
| 02 | `helper_functions.sql` | `is_org_member`, `current_org_role`, `has_permission`, and friends — all `SECURITY DEFINER` so RLS policies never recurse |
| 03 | `primary_admin_protection.sql` | The guard trigger, `transfer_primary_admin()`, the append-only audit writer |
| 04 | `rls_and_grants.sql` | RLS on every table, all policies, `REVOKE DELETE` |
| 05 | `auth_user_trigger.sql` | One profile per auth user; Primary Admin bootstrap on verified email |
| 06 | `seed_catalog_and_org.sql` | Permission catalog, role defaults, the org, the 5 teams, the bootstrap address |
| 07 | `revoke_anon_execute.sql` | Closes an anon-execute hole on `SECURITY DEFINER` functions |
| 08 | `my_membership_status.sql` | Lets a caller distinguish "not a member" from "invited" from "suspended" |
| 09 | `member_column_permissions.sql` | Column-level write grants on `org_members` |
| 10 | `manage_member_visibility.sql` | Widens profile visibility for an administrator managing a member |
| 11 | `dashboard_tables.sql` | **Module 2.** 2 enums, 8 read-only Dashboard tables, `presence_for()` |
| 12 | `dashboard_rls.sql` | **Module 2.** RLS + grants for the Dashboard tables — no write policy on any of them |
| 13 | `conversation_participant_recursion_fix.sql` | **Module 2 fix.** Breaks an RLS self-reference on `conversation_participants` found by the policy tests |

## Setting the Primary Admin email

This is the one value you must fill in. Until you do, **nobody** is bootstrapped as
Primary Admin — the trigger looks for a match, finds none, and moves on. That's the safe
failure: no one gets the role by accident.

```sql
update public.app_config
set value = 'horace@yourcompany.com'
where key = 'primary_admin_email';
```

Then have Horace sign in. On sign-in, if his **verified** email matches, the trigger
creates his `org_members` row as `primary_admin` and the protection trigger locks it.

Matching is case-insensitive and requires a verified address — an unverified email
proves nothing about who owns it, so it can never bootstrap an administrator.

## What the security model actually guarantees

These hold against the app, against a raw API call with a valid token, and against
anything else that can reach the database:

- **One Primary Admin per organization** — a partial unique index, not application logic.
- **Nobody but the Primary Admin can touch the Primary Admin's row** — a `BEFORE UPDATE
  OR DELETE` trigger. An Administrator calling the API directly with their own token is
  rejected by the database. The Primary Admin can't even quietly demote or disable
  themselves; control moves only through `transfer_primary_admin()`.
- **Cross-org isolation** — every policy is gated on `is_org_member(org_id)`, so a member
  of one org reading another's records gets zero rows rather than an error.
- **Disabled means locked out** — `is_org_member()` requires `status = 'active'`, so a
  suspended member's reads return nothing even while their session cookie is still valid.
  Their records stay intact.
- **No hard deletes** — `DELETE` is revoked from `anon` and `authenticated` on every
  business table. Removal sets `removed_at` / `archived_at`.
- **`app_config` is invisible to the application** — RLS is on with no policy at all, and
  privileges are revoked. Only `SECURITY DEFINER` functions read Horace's address.
- **Read Aloud is invisible, not greyed out** — `accessibility.read_aloud` is marked
  hidden. Anyone who doesn't hold it can't see it in the catalog, in role defaults, or in
  their own permission list. There is no control to disable and no setting to discover.
- **The audit log is append-only** — `INSERT`/`UPDATE`/`DELETE` are revoked; writes go
  through `log_audit()` only.

## What is NOT proven yet

Everything above is *built*. Phase 3 is where it gets *proven*, with real signed-in users
attacking the API directly:

- an Administrator's own token failing to demote, disable, or remove the Primary Admin
- a member of Org A reading zero rows of Org B
- a Team Member blocked from an admin action
- a hard delete rejected
- a suspended member locked out while their records survive

Until those tests run and pass, nothing here is marked complete in the Completion Report.

## A note on `FORCE ROW LEVEL SECURITY`

Deliberately not enabled. The `SECURITY DEFINER` helpers depend on the table owner
bypassing RLS; forcing it reintroduces the policy recursion the helpers exist to avoid.
If you ever turn it on, the policies on `org_members` will recurse infinitely.
