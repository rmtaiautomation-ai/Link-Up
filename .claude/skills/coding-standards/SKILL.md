---
name: coding-standards
description: Coding conventions for the Robots Helper codebase — naming, immutability, TypeScript, React, Supabase queries, SQL migrations and RLS, accessibility, and testing. Use when writing, reviewing, or refactoring any code in this repository.
metadata:
  origin: adapted for Robots Helper from an ECC baseline skill
---

# Robots Helper — Coding Standards

The shared floor for this codebase. Where this skill and `karpathy-guidelines` disagree,
**karpathy-guidelines wins** — it biases toward less code, and that is the right default here.

Where this skill and `MODULE-1-PLAN.md` disagree, **the plan wins**. The plan is the contract
with the approver; this is style.

## When to activate

- Writing or reviewing any code in this repository
- Adding a migration, an RLS policy, or a Supabase query
- Refactoring, or checking work before it is committed

## Principles

1. **Readability first.** Code is read more than written. Self-documenting beats commented.
2. **KISS.** Simplest thing that works. No premature optimization.
3. **DRY** — but only after the third occurrence. Two similar blocks are not a pattern yet.
4. **YAGNI.** Nothing speculative. If Module 1 does not need it, it goes in `LATER-MODULES.md`.

## Project layout (as built — do not restructure)

This project uses the **root-level** Next.js layout, not `src/`. Match it.

```
app/                  Routes (App Router). Route groups in parens: (auth)/
components/           Shared UI
lib/                  Thin data-access + config layer — the ONLY place that talks to Supabase
lib/supabase/         Supabase clients (server, browser, middleware)
supabase/migrations/  Versioned SQL. The database is defined here, never by dashboard clicks
supabase/seed/        Dev fixtures
tests/policy/         RLS / permission tests (Vitest)
tests/e2e/            End-to-end flows and screenshot evidence (Playwright)
docs/                 Completion report and module documentation
```

**File naming**

```
components/RoleBadge.tsx      PascalCase for components
lib/formatDate.ts             camelCase for utilities
hooks/useOrgMember.ts         camelCase, 'use' prefix for hooks
types/org.types.ts            camelCase, .types suffix
supabase/migrations/20260824120000_org_schema.sql   timestamp_snake_case
```

## TypeScript

**Naming** — descriptive nouns for values, verb-noun for functions.

```typescript
// GOOD
const isPrimaryAdmin = true
const activeOrgMembers = [...]
async function fetchOrgMembers(orgId: string) { }
function hasPermission(key: PermissionKey): boolean { }

// BAD
const flag = true
const x = [...]
async function members(id: string) { }
```

**No `any`.** If a type is genuinely unknown, use `unknown` and narrow it.

```typescript
// GOOD
type OrgRole = 'primary_admin' | 'administrator' | 'team_leader' | 'team_member'

interface OrgMember {
  id: string
  orgId: string
  userId: string
  role: OrgRole
  status: 'active' | 'invited' | 'suspended'
  joinedAt: Date
}

// BAD
function getMember(id: any): Promise<any> { }
```

Union literals over loose strings, so an invalid role is a compile error rather than a
runtime surprise. These mirror the Postgres enums — keep them in sync with the migration.

**Immutability by default.**

```typescript
// GOOD
const updatedMember = { ...member, role: 'administrator' }
const withNewTeam = [...teams, newTeam]

// BAD
member.role = 'administrator'
teams.push(newTeam)
```

`tsconfig.json` sets `strict` and `noUncheckedIndexedAccess`. Do not weaken either. If an
index access complains, handle the undefined case — it is telling you something true.

**Async: parallel when independent.**

```typescript
// GOOD — independent reads
const [profile, membership, teams] = await Promise.all([
  fetchProfile(userId),
  fetchMembership(userId),
  fetchTeams(userId),
])

// BAD — sequential for no reason
const profile = await fetchProfile(userId)
const membership = await fetchMembership(userId)
```

**Error handling: real failures only.** Handle what can actually happen — a network call, a
failed auth exchange, a malformed payload. Do not wrap impossible states in try/catch.

```typescript
// GOOD — the failure is real, and the message is actionable
const { data, error } = await supabase.from('org_members').select('role').single()
if (error) {
  throw new Error(`Could not load membership for the signed-in user: ${error.message}`)
}
```

Never swallow an error silently. Never log a token, a key, or a full session object.

## Supabase

**Select only the columns you need.** Never `select('*')` — it leaks columns into the client
bundle and breaks quietly when the schema changes.

```typescript
// GOOD
const { data } = await supabase
  .from('org_members')
  .select('id, role, status')
  .eq('org_id', orgId)

// BAD
const { data } = await supabase.from('org_members').select('*')
```

**All Supabase access goes through `lib/`.** Components do not construct clients or write
queries. This is the portability guarantee from the plan (§2) — one layer to change if the
backend ever moves.

**Never rely on the UI for authorization.** Hiding a button is not a permission check. Every
rule is enforced by RLS or a trigger, and proven by a test in `tests/policy/`.

**The service-role key is server-only.** It never appears in a file with `NEXT_PUBLIC_`, never
in a client component, never in a tracked file. `lib/env.ts` already refuses to hand it out in
the browser — do not route around that.

## SQL, migrations, and RLS

**Migrations are the source of truth.** Schema changes are versioned SQL in
`supabase/migrations/`, reviewable in Git, reproducible from an empty database. A change made
by clicking in the Supabase dashboard does not exist.

- One migration per logical change, forward-only, never edited after it has been applied.
- Timestamp-prefixed filenames so ordering is unambiguous.
- `snake_case` for tables and columns; plural table names (`org_members`, not `orgMember`).
- Every foreign key is a UUID. Never key on a name or an email.

**RLS on every table, without exception.** A table with RLS disabled is a data leak.

- Write policies against `SECURITY DEFINER` helper functions (`is_org_member()`,
  `current_org_role()`, `has_permission()`) so a policy never queries the table it protects —
  that is the classic Supabase recursion trap.
- Test the negative case. A policy is proven when the forbidden action **fails**, not when the
  allowed one succeeds.

**No hard deletes of business records.** `DELETE` is revoked from `authenticated`. Removal
sets `removed_at` / `archived_at`, so history survives a member leaving.

**Comment the intent of a policy, not its syntax.**

```sql
-- A suspended or invited member reads nothing. Status is checked here rather than in the
-- app so a raw API call with a valid token is blocked too.
create policy "active members read their org"
  on public.org_members for select
  using (is_org_member(org_id) and status = 'active');
```

## React

**Server Components by default.** Add `'use client'` only when you need state, effects, or
browser APIs — and put it on the smallest component that needs it, not the page.

**Typed props, no `React.FC`.**

```typescript
interface RoleBadgeProps {
  role: OrgRole
  size?: 'sm' | 'md'
}

export function RoleBadge({ role, size = 'md' }: RoleBadgeProps) { ... }
```

**Functional state updates when the next value depends on the previous one.**

```typescript
setCount(prev => prev + 1)   // GOOD
setCount(count + 1)          // BAD — can be stale
```

**Flat conditional rendering.**

```typescript
// GOOD
{isLoading && <Spinner />}
{error && <ErrorMessage error={error} />}
{data && <MemberList members={data} />}

// BAD — nested ternaries
{isLoading ? <Spinner /> : error ? <ErrorMessage error={error} /> : data ? <MemberList /> : null}
```

**Memoize only measured problems.** `useMemo` / `useCallback` on genuinely expensive work.
Wrapping every value is noise. When you do sort, copy first — `Array.prototype.sort` mutates.

```typescript
const sortedMembers = useMemo(() => [...members].sort(byName), [members])
```

## Styling and accessibility

Non-negotiable, from the plan (§5) and the spec's Section 14.

- **Use the design tokens** in `app/globals.css` — `var(--color-text)`, `var(--color-accent)`,
  and so on. Never hard-code a hex value in a component. Every token is defined for light and
  dark; a raw hex breaks one of them.
- **16px type floor.** Nothing below `1rem`. No exceptions for captions or labels.
- **Contrast meets WCAG AA and is measured, not eyeballed.**
- **Mobile-first**, verified at 375 / 768 / 1440.
- **Every interactive element is keyboard reachable** with a visible focus ring. The global
  `:focus-visible` treatment is already defined — do not remove it per-component.
- **Semantic HTML first.** A `<button>` before a `<div onClick>`. Label every input.
- Icons come from one set. No decoration for its own sake.

## Validation

Zod, at every boundary where untrusted data enters — form submissions, route handlers, env.

```typescript
import { z } from 'zod'

const InviteMemberSchema = z.object({
  email: z.email(),
  role: z.enum(['administrator', 'team_leader', 'team_member']),
  teamIds: z.array(z.uuid()).default([]),
})
```

Note this project is on **zod 4**: use `z.email()`, `z.uuid()`, `z.url()`, `z.iso.datetime()` —
the `z.string().email()` / `z.string().datetime()` forms are deprecated. Read failures off
`error.issues`.

Never validate a permission client-side and treat the result as authoritative. Client
validation is for the user's convenience; the database decides.

## Testing

**AAA structure, descriptive names.**

```typescript
test('an administrator cannot demote the primary admin', async () => {
  // Arrange
  const admin = await signInAs('administrator')

  // Act
  const { error } = await admin
    .from('org_members')
    .update({ role: 'team_member' })
    .eq('user_id', primaryAdminId)

  // Assert — the database refuses, regardless of what the UI allows
  expect(error).not.toBeNull()
  expect(await roleOf(primaryAdminId)).toBe('primary_admin')
})
```

- Name the behaviour, not the function: `'returns zero rows for a suspended member'`, not
  `'test rls'`.
- **Security tests must assert the bad thing failed** — and that state is unchanged. An error
  alone is not proof; check the record too.
- Attack from the API with a real low-privilege token, not through the UI.

## Comments

Explain **why**, never **what**.

```typescript
// GOOD
// Checked server-side because a suspended member may still hold a valid session cookie
// until it expires.
if (membership.status !== 'active') return redirect('/account-disabled')

// BAD
// Redirect if not active
```

JSDoc on exported functions in `lib/` — the shared surface. Not on every internal helper.

## Code smells

| Smell | Fix |
|---|---|
| Function over ~50 lines | Split into named steps |
| Nesting 4+ deep | Early returns / guard clauses |
| Magic numbers | Named constants (`const MAX_RETRIES = 3`) |
| `any` | A real type, or `unknown` plus narrowing |
| `select('*')` | Name the columns |
| Hard-coded hex color | A design token |
| A permission check only in the UI | An RLS policy, plus a test |
| Business logic in a component | Move it to `lib/` |

**Remember:** in this codebase, security correctness is not a style preference. A rule that
lives only in the interface is not a rule.
