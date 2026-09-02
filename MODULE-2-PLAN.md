# Robots Helper — Module 2 Build Plan
**Dashboard**

Builder: Rommel · Primary Admin / Approver: Horace · Plan date: 2026-09-02
Status: **PLAN ONLY — no code written yet, pending review**

Governing rule, unchanged:
**Build → Test → Fix → Retest → Pass → Submit Report → Primary Admin Approval → Next Module**

---

## 0. What Module 2 actually is

One sentence: *after signing in, a user lands on one organized Dashboard that tells them what needs their attention, shows seven related sections drawn from their own authenticated data, and works correctly at 1440px, 768px and 375px in both light and dark mode.*

Module 2 builds **presentation and data structure**. It does not build Chat, Jitsi, Cal.com, Google Drive, the client CRM, voice transcription, global search, or the notification engine. Those stay on the Later-Modules list.

The Dashboard's job, in Horace's words:

> *Show me what is happening and what needs my attention.*

---

## 1. Decisions taken, and the one Horace may want to overrule

### 1.1 The five-item navigation replaces the current four

Spec Section 2 names the approved navigation exactly:

**Dashboard · Chats · Meetings · Notifications · Settings**

The shell currently ships **Home · Members · Teams · Activity**, with a "Module 2 preview" badge. Members, Teams and Activity were built ahead of Module 1 sign-off at Rommel's request and were deliberately **excluded** from the Module 1 Completion Report — they are not an approved feature of any module yet.

**Decision:** the primary navigation becomes exactly Horace's five items. `/members`, `/teams` and `/activity` are **removed from the navigation** but the routes are left in place and still fully RLS-protected. They are unlinked, not deleted — no work is thrown away, and Section 21's rule holds:

> *Future sections do not accidentally expose unfinished functionality.*

They get a proper home when Settings is specified in its own module.

**Horace can overrule this.** If he wants member/team management surfaced now, the natural place is under Settings — but Section 2 says Settings is a placeholder in Module 2, so building it now would be scope creep. Recommendation stands: unlink, revisit when Settings is specified.

### 1.2 Sample data lives in the database, not in the frontend

Sections 5–11 all say the Dashboard "can use sample/test data". Section 19 says:

> *Do not hard-code my personal Dashboard data into the frontend.*

And the Definition of Done requires:

> *A user cannot see another user's private Dashboard information.*
> *Dashboard data respects organization membership.*
> *Backend authorization is not replaced by front-end hiding.*

A hard-coded array in a `.tsx` file cannot satisfy any of those three — there would be nothing to isolate and nothing to attack in a test. So Module 2 creates **real tables with real RLS**, seeded with sample rows in a **dev-only seed file** (never a migration, so Horace's live organization is not polluted).

This is the difference between a Dashboard that *looks* right and one whose security claims can actually be proven. It is also strictly less work later: Module 3+ extends these tables rather than replacing a mock layer.

**What this is not:** it is not building the Chat system, the notification engine, the follow-up system, or the client CRM. Each table gets a read path and RLS. No send, no realtime, no write UI, no integrations.

### 1.3 The Dashboard lives at `/`

`app/(app)/page.tsx` is already the post-login landing route. It currently renders an account-details screen; that screen's content is retired. Nothing about the auth gate changes.

### 1.4 The shell container widens

The shell is `max-w-5xl` (1024px). A genuine two-column dashboard at 1440px needs roughly `max-w-7xl` (1280px). This is a shell change that also affects the login, members, teams and activity pages — all of which get re-screenshotted as part of retesting.

---

## 2. What Module 1 already provides (reused, not rebuilt)

| Asset | Location | Module 2 use |
|---|---|---|
| Auth gate + `getAccessState()` | `lib/auth/access.ts`, `app/(app)/layout.tsx` | "Dashboard loads after authentication" and "authenticated user context" are already satisfied. Returns `viewer` (id, name, email, avatar) and `membership` (org id, org name, role, permissions), cached once per request |
| `organizations`, `profiles`, `org_members` | migration `…000100` | Org scoping and the "current user/context" header |
| `teams`, `team_members` | migration `…000100` | The Team section (Section 9). Already many-to-many against a single `profiles` row — Section 9's *"a person may belong to multiple teams, do not duplicate the person's account"* is **already true and already proven in Module 1** |
| `profiles.last_seen_at` | migration `…000100` | Column exists and is unused. Becomes the basis of automatic presence (Section 10) |
| RLS helpers `is_org_member`, `current_org_id`, `has_permission` | migration `…000200` | Every new table's policies are written against these — same pattern, same guarantees |
| Design tokens, light/dark, 16px floor | `app/globals.css` | Sections 16 and 17 are largely satisfied already. `--color-success` / `--color-warning` / `--color-danger` exist for status indicators |
| Measured contrast test | `tests/design/contrast.test.ts` | Section 17's *"continue measuring contrast rather than relying only on visual inspection"* — already automated, extended with new pairings |
| Responsive harness, 375/768/1440 × light/dark | `tests/e2e/responsive.spec.ts` | Section 15 and the Definition of Done's responsive rows. Harness exists; Dashboard assertions get added |
| Policy-test fixtures (two orgs, isolation org) | `tests/policy/fixtures.ts` | Cross-organization isolation for the new tables |

---

## 3. Data model — Module 2 additions

All tables: `org_id uuid not null references organizations(id)`, RLS enabled, deny by default, `created_at timestamptz not null default now()`. All relationships by UUID; no name or email is ever a foreign key.

### 3.1 `meetings` + `meeting_participants` (Section 5)

```
meetings
  id, org_id, title, client_name, company_name, purpose,
  starts_at, ends_at, created_by, created_at, cancelled_at

meeting_participants
  meeting_id, user_id, primary key (meeting_id, user_id)
```

A meeting item can render *John Smith · ABC Construction · 10:00 AM · Client Meeting* from these columns exactly. `meeting_participants` is what makes Section 19 real — "Upcoming Meetings" means **the signed-in user's** meetings, not the org's.

No Cal.com fields, no Jitsi room, no join URL. Sections 5 and 12 both forbid them.

### 3.2 `client_bookings` (Section 6)

```
client_bookings
  id, org_id, client_name, company_name, reason, meeting_time,
  assigned_to (user_id, nullable), acknowledged_at, created_at
```

Exactly the four approved display fields. **No phone number, no address** — Section 6 forbids them, so they are not in the schema at all rather than merely hidden from the card.

### 3.3 `conversations` + `conversation_participants` + `messages` (Section 7)

```
conversations              id, org_id, title, last_message_at
conversation_participants  conversation_id, user_id
messages                   id, conversation_id, sender_id, body, created_at
```

Section 7 says the Dashboard must be *"prepared to display recent conversations from the future Chat module"*. A throwaway `chat_previews` table would be discarded in Module 3 and would not honour that. This is the minimum honest shape.

**Strictly read-only in Module 2.** No compose box, no send action, no realtime subscription, no `/chats` interface. The Dashboard reads the latest message per conversation the user participates in, and renders sender name plus a truncated body.

### 3.4 `client_follow_ups` (Section 8)

```
client_follow_ups
  id, org_id, client_name, company_name, label, due_on,
  owner_user_id, completed_at, created_at
```

`label` is free text so *Proposal Needed*, *Follow-Up Today* and *Meeting Tomorrow* all render without inventing an enum the later follow-up module would have to fight. Ordering surfaces the most important active items — `completed_at is null`, soonest `due_on` first, capped.

### 3.5 `notifications` (Section 11)

```
notification_kind enum: client_booking | message | meeting_soon | file | follow_up

notifications
  id, org_id, user_id, kind, title, related_type, related_id,
  read_at, created_at
```

`user_id` scoped, not just org scoped — a notification is personal. This is the single strongest Definition-of-Done test in the module: *a user cannot see another user's private Dashboard information*.

**Not the notification engine.** No delivery, no push, no email, no fan-out triggers, no mark-all-read. Rows are seeded; the Dashboard reads the most recent few.

### 3.6 No presence table (Section 10)

Section 10 is explicit: *"Do not require the user to manually maintain their status."* So status is **derived, never stored and never set by hand**:

| Status | Derivation |
|---|---|
| **In a meeting** | The user is a participant in a meeting where `now()` falls between `starts_at` and `ends_at` |
| **Available** | `last_seen_at` within the last 5 minutes |
| **Away** | `last_seen_at` within the last 30 minutes |
| **Offline** | Anything older, or never seen |

Implemented as a SQL helper (`public.presence_for(user_id)`) so the rule lives in one place and a later realtime presence system replaces the function body without touching a single component. The thresholds are deliberately boring — Section 4 forbids a complicated system, and Section 10 says the complete presence system comes later.

### 3.7 RLS, uniformly

- **Org-scoped tables** (`meetings`, `client_bookings`, `client_follow_ups`, `conversations`): select where `is_org_member(org_id)`.
- **Personal rows** (`notifications`): select where `user_id = auth.uid()` **and** `is_org_member(org_id)`.
- **Participation-gated** (`messages`): readable only if the caller has a row in `conversation_participants` for that conversation.
- **No insert / update / delete policies in Module 2.** Nothing in this module writes. Absent policies deny — the correct default, and one less surface to attack.
- `anon` gets execute on nothing, matching migration `…000700`.

### 3.8 Seeding

`supabase/seed/module2_sample.sql` — dev only, idempotent, never referenced by a migration. Creates sample meetings, bookings, conversations, follow-ups and notifications for the dev test accounts so the Dashboard has something to show. Production stays empty, and an empty Dashboard is a **correct** Dashboard: it renders *You're all caught up.*

---

## 4. Smart Overview — deliberately simple (Section 4)

Section 4 says the prioritization *"can start simple"* and explicitly forbids a complicated AI system. So it is a single ranked query, not a scoring engine.

An item enters **Needs Attention** if it is one of:

1. 📅 A meeting the user is in that starts within the next 30 minutes
2. 🔔 A client booking created in the last 24 hours and not yet acknowledged
3. ✅ A follow-up owned by the user, not completed, due today or overdue

Sorted by urgency (soonest first), **capped at 5**. If the list is empty, the band renders:

> **You're all caught up.**

The seven normal sections render underneath either way — the Definition of Done requires that *"normal Dashboard sections remain available when all caught up."*

Every section is capped too (Upcoming Meetings 5, Bookings 4, Chats 4, Follow-ups 5, Notifications 6, Team all members of the viewer's teams). The Definition of Done requires *"Dashboard does not display unlimited data by default."* Each card carries a "View all" affordance that routes to the placeholder section, which is where the full list will eventually live.

---

## 5. Navigation and routes

| Route | Module 2 state |
|---|---|
| `/` | **Dashboard — fully functional.** The module's deliverable |
| `/chats` | Placeholder page. Names the section, says it arrives in a later module. No chat UI |
| `/meetings` | Placeholder page. Target of "View Meetings" and of Start Meeting |
| `/notifications` | Placeholder page. Target of the Notifications card's "View all" |
| `/settings` | Placeholder page. No settings controls |
| `/members`, `/teams`, `/activity` | Routes retained, unlinked from navigation (see 1.1) |

Placeholders share one component so they cannot drift into accidentally doing something. Each states plainly what will live there — an honest empty room, not a broken feature.

The current nav is a flat row of links. At 375px, five items plus the org name need a real decision rather than wrapping: the plan is a compact icon + label row of five, verified at 375px by the existing overflow assertion.

**Global search placeholder (Section 14):** a search affordance sits in the header at the width the real search will occupy. It is visibly non-functional — disabled, labelled, and announced to screen readers as unavailable. Section 14 asks for the *space*, not the feature.

---

## 6. Interface — one workspace, not seven boxes (Section 3)

Two columns on desktop and tablet, collapsing to one on phone.

```
┌──────────────────────────────────────────────────────────┐
│  Header: org · global search placeholder · theme · you   │
│  Nav: Dashboard  Chats  Meetings  Notifications  Settings│
├──────────────────────────────────────────────────────────┤
│  Good morning, Rommel — Robots Helper                    │
│  ┌────────────────────────────────────────────────────┐  │
│  │ NEEDS ATTENTION                                    │  │
│  │ 📅 Meeting in 30 minutes  🔔 New booking  ✅ Due   │  │
│  └────────────────────────────────────────────────────┘  │
├───────────────────────────────┬──────────────────────────┤
│ Upcoming Meetings             │ ▸ Start Meeting          │
│ New Client Bookings           │ Team                     │
│ Recent Chats                  │ Notifications            │
│ Active Client Follow-Ups      │                          │
└───────────────────────────────┴──────────────────────────┘
```

Section 3 warns against *"seven unrelated boxes"*. The mechanism for avoiding that is a **single card primitive** — one `DashboardCard` component owning padding, border, radius, shadow, heading level, icon slot and footer-action slot. Every section is that component with different children. Consistency becomes structural rather than a thing to remember.

Start Meeting sits at the top of the right column as the one visually prominent action (Section 12) — accent-filled, where every other control is bordered.

**Start Meeting is a button and a route, and nothing else.** No Jitsi, no room creation, no audio device work. Sections 12 and 13 are absolute on the surrounding point, and it is worth writing down here so it cannot be forgotten: **no camera button, no video toggle, no video preview, no video grid, no video settings, anywhere.** Robots Helper is audio-first. This gets re-checked by grep before the report is written.

Team members render as *name · status dot · status text · Chat | Call*, where Chat and Call are disabled placeholders with accessible names explaining they arrive later.

---

## 7. Responsiveness (Section 15)

| Width | Layout |
|---|---|
| 1440px desktop | Two columns, roughly 2fr / 1fr, inside `max-w-7xl` |
| 768px tablet | Two columns still, evenly split, tighter gutters |
| 375px phone | Single column. **Needs Attention first, Start Meeting immediately after** — Section 15 says the collapse must be intelligent, and the prominent action must not sink to the bottom of a long scroll |

Section 15's *"do not simply shrink everything"* means type does not scale down: Module 1's 16px floor holds at every width, already enforced by an automated assertion.

The five failure modes Section 15 names — horizontal overflow, unreadably small, overlap, impossible to click, awkward scrolling — map to concrete checks: the existing `scrollWidth <= clientWidth` assertion, the existing 16px floor assertion, a new bounding-box overlap check on card headers, and a new assertion that every interactive control's hit box is at least 44×44px.

---

## 8. Accessibility (Section 16)

Continuing Module 1's standards, plus what this module specifically introduces:

- **Status is never colour alone.** Every status dot is paired with its literal text — *Available*, *In a meeting*, *Away*, *Offline*. The dot is decorative (`aria-hidden`); the text is the information. This is the Definition of Done's *"status includes readable text, not only color"*, and it is asserted in a test rather than eyeballed.
- **Semantic structure.** One `h1`, each card a `section` with `aria-labelledby` pointing at its own `h2`, lists as `ul`. The Needs Attention band is a `section` too, first in DOM order so a screen reader meets it first.
- **Keyboard.** Every card action is a real `button` or `Link`. Placeholder controls are `disabled` with an accessible explanation rather than clickable dead ends. Tab order follows visual order in both layouts.
- **Targets.** 44×44px minimum, asserted.
- **Labels.** No icon-only control without an accessible name.
- **Large text.** Layout verified at 200% browser zoom — the Definition of Done's *"layout remains usable with larger text."*

---

## 9. Light and dark mode (Section 17)

Same layout, same hierarchy, different token values — Section 17 forbids two different designs, and the token architecture already makes that the path of least resistance. Any new colour introduced for the status indicators or the Needs Attention band is added as a token in **both** themes and added to `tests/design/contrast.test.ts`, which computes real WCAG ratios from the parsed CSS.

---

## 10. PWA (Section 18)

Section 18's requirement is *"make sure Module 2 does not interfere with PWA support"* — not that PWA is built. Nothing planned here interferes: no service worker decisions, no window-size branching, no separate mobile codebase, one responsive React tree. `app/manifest.ts` stays on the Later-Modules list.

This gets **verified rather than assumed**: the report will state that the Dashboard renders correctly in standalone display mode, checked by emulating `display-mode: standalone` in Playwright.

---

## 11. Security and data isolation — how the claims get proven

The three Security/Data rows in the Definition of Done are attacked, not asserted:

| Claim | Proof |
|---|---|
| A user cannot see another user's private Dashboard information | A policy test signs in as user B with a real token and queries user A's `notifications` rows directly through PostgREST. Expect zero rows |
| Dashboard data respects organization membership | The existing isolation-org fixture gets Module 2 sample rows. A member of the Robots Helper org queries them directly. Expect zero rows |
| Backend authorization is not replaced by front-end hiding | Every one of the above is a raw API call with no browser and no React involved. If the UI were deleted, the answer would be identical |

Additionally: the Dashboard renders nothing RLS did not return, and there is no service-role key on any Dashboard code path.

---

## 12. Build sequence — small, testable steps

| Phase | Work | Done when |
|---|---|---|
| **0** | This plan approved | Horace or Rommel signs off |
| **1** | Migrations: enums, tables, `presence_for()`, RLS, grants | `supabase/verify.sql` clean; migrations apply to a fresh database |
| **2** | Policy tests **first** — cross-org and cross-user isolation | Tests fail meaningfully before the seed, pass after |
| **3** | Dev seed `module2_sample.sql` | Dashboard has data for test accounts; production stays empty |
| **4** | `lib/dashboard/` data access — one function per section, all org- and user-scoped; plus the `last_seen_at` touch | Typecheck clean; each function returns capped, ordered rows |
| **5** | Shell: five-item nav, widened container, search placeholder, four placeholder routes | Nav works at all three widths; placeholders expose nothing |
| **6** | `DashboardCard` primitive, then the seven sections | Every Definition-of-Done "section exists" row satisfied |
| **7** | Needs Attention band + "You're all caught up" | Both states render; sections remain visible in both |
| **8** | Responsive, contrast, a11y, target-size and overlap assertions | All green at 375/768/1440 × light/dark |
| **9** | Screenshot evidence capture | Desktop / tablet / phone × light / dark, plus both Smart Overview states |
| **10** | Fix → retest everything → write `docs/MODULE-2-COMPLETION-REPORT.md` | 18/18 report rows PASS, zero known failures |

Module 1's existing tests break at Phase 5 — `tests/e2e/responsive.spec.ts` asserts a `/Welcome/` heading, and the footer still reads "Module 1 — foundation, organization, and login." Those get **updated, never deleted**. A test deleted to make a build green is a failure recorded as a pass.

---

## 13. How each Definition-of-Done item gets proven

| Definition-of-Done item | Proof |
|---|---|
| Dashboard loads after authentication | E2E: sign in, land on `/`, Dashboard heading visible |
| Dashboard uses the authenticated user's data/context | E2E: two different users sign in; each sees their own name, org, meetings and notifications — different content from the same code |
| Two-column desktop layout works | E2E at 1440px: left and right column bounding boxes side by side, not stacked |
| Tablet layout works | E2E at 768px, plus screenshot |
| Phone layout works | E2E at 375px: columns stacked, Needs Attention and Start Meeting in the top region |
| No horizontal overflow | Existing `scrollWidth <= clientWidth` assertion, all widths, both themes |
| Dashboard clearly identifies the current user/context | E2E: user name and organization name both present |
| Dashboard navigation item works | E2E: click Dashboard from a placeholder route, land on `/` |
| Chats / Meetings / Notifications / Settings navigation exists | E2E: each link present, navigates, renders its placeholder |
| Future sections do not expose unfinished functionality | E2E: each placeholder page has no enabled control beyond navigation |
| Seven sections exist | E2E: each section heading present by accessible role |
| Important items surfaced prominently | E2E: with an imminent meeting seeded, it appears in Needs Attention above the sections |
| Does not display unlimited data | Unit: every query capped. E2E: seed 30 rows, count rendered items |
| "You're all caught up" appears | E2E: a user with no attention items sees the message |
| Normal sections remain when caught up | Same test: section headings still present |
| Team members / status displayed | E2E: team member names and status text visible |
| Status includes readable text, not only colour | E2E: assert on the literal strings *Available* / *In a meeting* / *Offline*, never on a colour |
| Multiple teams without duplicate accounts | Proven in Module 1; re-asserted here — one person in two teams renders once in the Team card |
| Light / dark mode work | Existing theme harness × Dashboard |
| Contrast accessible in both modes | `tests/design/contrast.test.ts`, extended |
| Borders visible / text readable / controls identifiable | Contrast test covers border and text tokens; the 16px floor assertion covers readability |
| 1440 / 768 / 375 pass | Existing viewport matrix, extended to the Dashboard |
| Keyboard navigation usable | E2E: tab through the Dashboard, assert focus order and that every card action is reachable |
| Buttons have meaningful labels | E2E: no interactive element with an empty accessible name |
| Interactive controls adequate size | New 44×44px assertion |
| Information not conveyed only through colour | Covered by the status-text assertion |
| Layout usable with larger text | E2E at 200% zoom, no overflow |
| Backend authorization / isolation / private data | Section 11 above — three raw-API policy tests |

That is the 18 report rows backed by concrete checks. Nothing in the report will be asserted from theory.

---

## 14. What I will NOT build in Module 2

Straight from Sections 5, 7, 11, 12, 13, 14, 20 and 24:

- Chat — no sending, no realtime, no chat interface
- Jitsi — no rooms, no audio session, no SDK
- Cal.com — no integration, no availability, no booking flow
- Google Drive
- Client CRM / client pipeline / full client records
- Voice transcription
- The notification engine — no delivery, no push, no fan-out
- The follow-up system — read-only rows only
- Global search — space reserved, feature not built
- Real-time presence — derived status only
- **Any video anything**: no camera button, video toggle, video preview, video grid, video settings
- Complicated analytics, unrequested charts, sales forecasting, AI dashboards, complicated filters, multiple dashboard pages, unnecessary widgets, project-management features
- Settings screens, PWA manifest, hosting changes
- Module 3 and beyond, in any form

Anything requested mid-build that appears on this list gets written into `LATER-MODULES.md` with a date and a reason, exactly as Module 1 did.

---

## 15. Known risks

| Risk | Mitigation |
|---|---|
| **Scope creep through the data layer.** Building six tables looks like building six features | Read paths only. No insert/update/delete policies at all. Section 14's list above is the gate, and every table carries a comment naming the module that will own it |
| **The five-item nav at 375px** — five labels plus an org name is genuinely tight | Compact icon + label items, verified by the existing overflow assertion rather than by eye. If it will not fit honestly, the fallback is a bottom tab bar on phone, which is the native pattern anyway |
| **The Team card and "multiple teams"** — a person in three teams could render three times | Query returns distinct users across the viewer's teams. Explicitly asserted, because Section 9 calls it out by name |
| **Widening the shell re-breaks Module 1 screenshots** | Every Module 1 responsive test is re-run and every screenshot regenerated. Module 1's claims are re-proven, not assumed to survive |
| **An empty production Dashboard reads as broken** | It is not — it is the "You're all caught up" state the Definition of Done requires. Every section also has a designed empty state saying what will appear there |
| **Presence thresholds are arbitrary** | They are, deliberately. One SQL function, one place to change, documented as provisional until the real presence system lands |
| **`last_seen_at` is never written** | Module 1 created the column but nothing updates it. Module 2 needs a minimal touch-on-request update, or every user reads Offline. Small, but it is real work, and it is in Phase 4 |

---

## 16. Immediate next actions (after approval)

1. Create the migration for enums, tables, `presence_for()`, RLS and grants.
2. Write the isolation policy tests before the seed exists, and watch them fail.
3. Seed dev sample data; watch them pass.
4. Build `lib/dashboard/`, then the shell, then the cards.
5. Test → fix → retest until zero known failures.
6. Write `docs/MODULE-2-COMPLETION-REPORT.md` in Horace's Section 23 format, with the screenshot evidence attached.

---

**Builder:** Rommel · **Plan status:** awaiting review
