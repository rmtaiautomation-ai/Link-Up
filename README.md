# Robots Helper

Internal team application. Built module by module under the rule:

> **Build → Test → Fix → Retest → Pass → Approve → Next Module**

**Module 4 (Chat & Conversations)** is built and tested — plan in
[MODULE-4-PLAN.md](MODULE-4-PLAN.md), spec in [docs/MODULE-4-SPEC.md](docs/MODULE-4-SPEC.md),
report in [docs/MODULE-4-COMPLETION-REPORT.md](docs/MODULE-4-COMPLETION-REPORT.md) — pending
Primary Admin approval before Module 5 starts. Module 1 (Foundation, Organization, Login),
Module 2 (Dashboard) and Module 3 (People & Teams) are done and approved — see the matching
`MODULE-N-PLAN.md` files and [docs/](docs/) for each completion report. Anything not in the
current module's plan is in [LATER-MODULES.md](LATER-MODULES.md).

## Stack

Next.js (App Router) · React · TypeScript · Tailwind CSS · Supabase (Postgres, Auth, RLS) ·
Playwright · Vitest

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the Supabase values
npm run dev                  # http://localhost:3000
```

`.env.local` is git-ignored and must stay that way. The service-role key never goes in a tracked
file.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Dev server on port 3000 |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## Layout

```
app/                 Routes (App Router)
components/          Shared UI
lib/                 Thin data-access + config layer — nothing else talks to Supabase directly
supabase/migrations/ Versioned SQL. The database is defined here, never by dashboard clicks
supabase/seed/       Dev fixtures
tests/policy/        RLS / permission tests (Vitest)
tests/e2e/           End-to-end flows and screenshot evidence (Playwright)
docs/                Completion report and module documentation
```
