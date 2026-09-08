# Robots Helper — Module 4 Completion Report

**Builder:** Rommel
**Module:** Chat & Conversations
**Version:** 1.0
**Date:** 2026-09-08

## Overall Result: **PASS**

**318 of 318 automated tests pass** (243 database/policy tests + 75 browser tests), plus a
clean `typecheck`, `lint`, and production `build`. Every claim in this report was proven
live against the real system and the real database — nothing here is asserted from theory.

`/chats` is a fully functional chat screen: a People and Teams rail; a distinct
near-black conversation box with white text, framed by a soft teal surround (spec §4,
§5, §34–§36); text messages that arrive in every open window with no reload (spec §24);
reactions, edit, delete, and admin deletion with an audit trail; file attachments with a
real size cap and real magic-byte rejection of disguised executables; voice messages
with browser-native live transcription; Read Aloud, visible and usable only to whoever
holds `accessibility.read_aloud`; and offline handling that queues an unsent message
rather than losing it. Backend authorization was attacked directly with real signed-in
users' own tokens — 53 automated policy tests written specifically for this module —
never inferred from what the interface shows or hides.

---

## Test Summary

| Category | Result | Notes |
|---|---|---|
| People conversations | PASS | The People rail lists every other active org member once; selecting one opens (or reuses) the one-on-one conversation via `open_direct_conversation()` |
| Team conversations | PASS | The Teams rail lists the viewer's active teams; exactly one conversation per team, enforced by a database constraint, not application logic |
| Text messaging | PASS | Enter sends, Shift+Enter inserts a newline, the Send button does the same — all three proven with real keyboard events, not stubbed clicks |
| Realtime updates | PASS | Two real signed-in browser contexts exchanging messages both directions, live, no reload — the literal Checkpoint 1 requirement |
| Message actions | PASS | Read Aloud, Copy, Edit, Delete, React — no Reply (threads were ruled out, spec §3) |
| Reactions | PASS | The eleven approved emoji only — an unapproved one is rejected by a database CHECK constraint, not merely absent from the picker |
| Attachments | PASS | Real upload verified live; an oversized file and a disguised executable (a genuine MZ header renamed `invoice.pdf`) both genuinely rejected, not merely designed to be |
| Voice messages | PASS | Record → Stop → Preview → Send/Discard, verified live; a recording never sends itself the moment it stops |
| Voice transcription | PASS | Browser SpeechRecognition, live during recording, $0 cost; Chrome/Edge only — `transcriptStatus` makes "unsupported" a first-class state, not a failure, and the audio always stays playable regardless |
| Admin Read Aloud | PASS | Whoever holds `accessibility.read_aloud` sees and can use the action, verified live |
| Non-Admin Read Aloud restriction | PASS | No control in the DOM for a non-holder (verified live) **and** the `read_aloud_message()` RPC itself refuses a non-holder's own valid token directly (verified against the backend, not just the UI) |
| Permissions | PASS | 53 policy tests attacking every claim directly: private conversations closed to non-participants (including the Primary Admin, deliberately), removal from a team revoking chat access on the *same* still-valid token, cross-organization isolation |
| Admin deletion/audit | PASS | A `messages.delete_any` holder can delete another's message; `log_audit()` records `message.admin_deleted` with the actor, message, and time |
| Offline/reconnect | PASS | Typed while offline → queued with a plain-language message, never silently lost → sent automatically the moment the browser's `online` event fires |
| Desktop 1440px | PASS | Conversation box measured at ~70% of viewport, inside spec §33's target range |
| Tablet 768px | PASS | No horizontal overflow, no sub-16px text |
| Phone 375px | PASS | Rails and the open conversation are mutually exclusive (spec §32); a deliberately long message wraps instead of overflowing |
| Light mode | PASS | New chat colour tokens measured against WCAG, not eyeballed — see Problems Found |
| Dark mode | PASS | Same tokens re-measured; the box stays near-black while the surround lightens just enough to stay visibly separate (spec §35) |
| Accessibility | PASS | Every enabled control has a real accessible name and clears 44×44px; the composer is keyboard-reachable and usable |
| Module 1 regression | PASS | `tests/policy/security.test.ts`, `auth.test.ts`, `google-oauth.test.ts` all still green |
| Module 2 regression | PASS | `tests/policy/dashboard.test.ts` green, including its write-path assertion deliberately strengthened rather than broken (see Problems Found) |
| Module 3 regression | PASS | `tests/policy/teams.test.ts` and `tests/e2e/people-teams.spec.ts` both still green |
| Typecheck | PASS | `tsc --noEmit` clean |
| Lint | PASS | `eslint .` clean |
| Production build | PASS | `next build` clean, all 17 routes compile |

**26 of 26 categories PASS.**

---

## Problems Found

Five real problems were found and fixed during this module, documented here rather than
only in code comments, continuing the practice from every prior module's report.

**1. A security-critical migration was written but silently never applied — again.** The
exact class of gap Module 3's own report flagged as a lesson (a real security fix that
existed in the repo but not in the live database) happened once more here, mid-build,
and was caught the same way: writing the attack tests *before* the migration exists, so
that "43 of 51 tests fail" is proof the tests test something, not a false pass. Applying
Phase 1's migrations turned that into 44/51 — evidence the database side was real.

**2. A genuine PostgreSQL/RLS interaction blocked every message deletion.** The `messages`
UPDATE policy included `deleted_at is null` in its `USING` clause, intending "you can
only touch a message that isn't already deleted." PostgreSQL, however, re-validates a
permissive UPDATE policy's `USING` expression against the row the update *produces*, not
only the row as it stood before — so the very act of setting `deleted_at` made the row
fail the same clause meant to permit the change. Confirmed directly, including with a
raw HTTP request carrying an explicit `Prefer: return=minimal` header (ruling out a
client-library quirk): every delete attempt failed with PostgreSQL's own generic RLS
rejection, never the trigger's own clear error. Fixed with the same tool this schema
already reaches for whenever RLS's shape doesn't fit an action — a `SECURITY DEFINER`
function, `delete_message()`, which runs as its owner and so bypasses the conflict,
while `enforce_message_column_permissions()` still decides who may actually do it.

**3. A real N+1 network problem, found by the permanent test suite, not invented for it.**
The first version of `tests/e2e/chat.spec.ts` failed 13 of 22 tests. Two wrong theories
were chased first (a realtime-subscription-timing race, then a dev-server cold-compile
delay) before direct console/network instrumentation showed the real cause: this
module's own demo conversation had accumulated dozens of messages, several attachments,
and a voice message over a full day of manual testing, and two places in
`ConversationView.tsx` were firing one independent network request *per item* on every
page load — `markDelivered()` once per unread message, and every `AttachmentCard`/
`VoicePlayer` fetching its own signed URL independently. A burst of a dozen-plus
concurrent requests queued behind each other; a message send that should be instant
measured at **7.4 seconds**, stuck behind the pile-up. This was never only a test
problem — any real, actively-used conversation reaches this same message count
eventually, and every person opening it would have paid the same cost. Fixed at the
source: `markDelivered()` now takes an array and does one upsert; a new
`getAttachmentUrls()` batches every signed-URL fetch for the messages on screen into one
call via Supabase Storage's own bulk `createSignedUrls`, rather than one call per file.

**4. The 16px text floor and 44×44px touch-target rules, both broken during the UI
build.** `text-sm`/`text-xs` appeared in thirteen places across the new chat components
— a grep of the rest of the codebase turned up zero prior uses of either class anywhere;
every other screen has held the 16px floor since Module 1. Also found: the per-message
"more actions" trigger (32×32px) and the reaction toggle chips (32px min-height), both
under the 44px floor. All fixed in Phase 7 and reverified live with this project's own
`assertTypeFloor`/`assertNoHorizontalOverflow` and 44px/accessible-name loops, across
375/768/1440px and both themes.

**5. `/chats` was missing the "← Home" link every other real page has.** This app's top
bar deliberately carries no navigation links (spec §22); every functional page is
required to supply its own way back to the card grid. People, Teams, and Settings all
have one; `/chats` did not — an oversight from when it was still the `ComingSoon`
placeholder, never corrected across five phases of turning it into a real page. Caught
only by running the *entire* project's e2e suite, not just this module's own tests, at
the very end of Phase 9. Added, matching `people/page.tsx`'s exact markup.

---

## Fixes Completed

| Problem | Fix |
|---|---|
| Column-permission trigger and RLS policies written but not yet live | Applied via the Supabase SQL editor; re-verified by watching the attack tests flip from failing to passing |
| `messages` UPDATE policy's `deleted_at is null` clause made deletion fail its own check | New migration `20260907000600_delete_message_function.sql` — `delete_message()`, a `SECURITY DEFINER` function, is now the only sanctioned deletion path |
| N+1 network requests for delivery marks and attachment URLs | `markDelivered(messageIds[])` and `getAttachmentUrls(paths[])`, both batched to one round trip regardless of conversation length |
| `text-sm`/`text-xs` (13 places) and two sub-44px controls | All replaced with `text-base` and `min-h-11`/`h-11 w-11`, matching the rest of the app |
| `/chats` had no way back to the home grid | Added the same `← Home` link `people/page.tsx` already established |

---

## Retest Results

**All required tests passed: YES**

- **243 database and policy tests**, including **53 in `tests/policy/chat.test.ts`**
  written specifically for this module — private-conversation isolation (including
  against the Primary Admin), find-or-create conversation semantics, exactly-one-
  conversation-per-team, live team-removal revoking chat access on the same still-valid
  token, suspended-account lockout, archived-team history preservation, forged-sender
  rejection, edit restricted to the author, delete disappearing for everyone while
  surviving for the audit trail, `messages.delete_any` granted vs. not, unapproved-emoji
  rejection, Read Aloud refused to a non-holder calling the RPC directly, deliveries
  carrying no read/seen information, and cross-organization isolation — all run live
  against the real Supabase project with real signed-in users' own tokens, never the
  service-role key.
- **75 browser tests** (`npm run test:e2e`, every spec file in the project, run twice to
  be sure) — the new `tests/e2e/chat.spec.ts` (22 tests: realtime both directions,
  message actions, attachments including both rejection paths, voice, offline,
  responsive × theme, accessibility) plus the complete pre-existing auth, dashboard,
  People/Teams, top-bar, and responsive suites — all passing, confirming this module
  introduced zero regressions elsewhere.
- `npm run typecheck`, `npm run lint`, and `npm run build` all clean.
- Full suite re-run a final time after every fix in this report; same result.

**318 tests total (243 policy + 75 e2e). 318 passing.**

---

## Addendum — Post-Report Design Revision (2026-09-08)

After this report's first push to GitHub, Rommel reviewed the live build against a
Messenger screenshot and asked for one specific change: the People and Teams rail should
carry a second line per row (a real last-message preview and relative time), matching
Messenger's layout only — not its colors, and excluding its app-switcher icon strip,
which was explicitly out of scope.

Built in `lib/chat/queries.ts` (real last-message lookups), `lib/chat/types.ts`, and
`app/(app)/chats/ChatRails.tsx`. Two `tests/e2e/chat.spec.ts` locators had to be scoped
to the conversation region specifically, because the new preview text legitimately
duplicates message text that was already asserted elsewhere on screen — not app bugs.

Re-verified independently (each suite run standalone to rule out shared-database
interference): full Playwright suite 75/75, `chat.spec.ts` alone 22/22 (twice), Vitest
243/243, clean typecheck/lint/build. Committed as `fdb3e5e` and pushed to `main`.

**318 of 318 tests still pass after this revision — the total test count is unchanged
because the fix was to test scoping, not new coverage.**

---

## Screenshots / Evidence

Captured against the real demo accounts, stored in `screenshots/`:

- `chats-light.png` / `chats-dark.png` — the People chat (`Alan Turing`), desktop
  1440px, showing the full message history including text, reactions, attachments, and
  a voice message with its transcript state
- `chats-phone.png` / `chats-tablet.png` — the same conversation at 375px / 768px
- `chats-team-conversation.png` — a real message sent in the `Construction Matchmaking`
  team conversation
- `chats-empty-state.png` — the "Start a conversation with Mike" empty state, before any
  message exists

All reproducible by running `tests/e2e/chat.spec.ts`'s Responsive describe block.

---

## Security Evidence

- **Private conversation isolation** — `tests/policy/chat.test.ts`: a colleague in the
  same organization who is not a participant reads zero rows; even the **Primary Admin**
  cannot read a private conversation they are not in (deliberately — the power to delete
  any message is not the power to read every conversation).
- **Team conversation authorization** — an active member reads it; an org colleague not
  on the team reads zero rows; removal from the team revokes access on the *same, still
  valid* token with no sign-out required.
- **Admin message deletion** — proven both ways: a holder of `messages.delete_any`
  succeeds live in the browser (`tests/e2e/chat.spec.ts`) and directly against the
  backend (`tests/policy/chat.test.ts`); an Administrator *without* the grant is refused,
  proving it is not a role default.
- **Audit record** — `log_audit('message.admin_deleted', …)` fires on every admin
  deletion, distinct from a self-delete (`message.deleted`), determined server-side by
  comparing the actor to the message's own sender — never trusted from the client.
- **Non-Admin Read Aloud restriction** — a Team Member's own valid token calling
  `read_aloud_message()` **directly**, bypassing the UI entirely, is refused with
  `42501`; the permission key never appears in a non-holder's `current_permissions()`.
- **Organization isolation** — a member of another organization reads zero conversations
  and zero messages, cannot post into one of ours, and cannot join one of our team
  conversations.

---

## Unfinished Items

- ~~**100 MB attachments** (spec §11)~~ — **Resolved 2026-09-08.** Not reachable on the
  current Supabase plan (Free hard-caps a single upload at 50 MB, confirmed against the
  pricing page before building). Rommel decided to **stay on the 50 MB free-plan cap for
  now** — no Supabase Pro upgrade at this time. The mechanism remains built with the cap
  as one constant (`MAX_ATTACHMENT_BYTES`), so raising it later is still a one-number
  change if that decision changes.
- ~~**Google Drive as attachment storage** (spec §11)~~ — **Resolved 2026-09-08.** Rommel
  decided this **stays deferred** for now. Not built this round; attachments live in a
  private Supabase Storage bucket, with the architecture (a `storage_path` column, not a
  public URL baked into the row) deliberately kept compatible with a future migration to
  Drive without a schema change, whenever it's picked back up.
- **Voice transcription is Chrome/Edge only** — Safari/Firefox recordings still send,
  play back, and remain fully functional; they simply carry `transcriptStatus:
  'unsupported'` instead of a transcript. Documented, not hidden.
- Everything explicitly out of scope per spec §41 (Jitsi, Cal.com, client CRM, meeting
  recording, Drive folder organisation, global search, the notification engine, admin
  settings, invite-by-email/invite-link) — untouched, as instructed.

Both cost/scope questions above were the only items still open after Phase 9; both are
now closed by the Primary Admin's decision, leaving nothing outstanding for Module 4.

---

## Builder Sign-Off

**Rommel:** _________________________ **Date:** _________________________

## Primary Admin Review

*Do not proceed to Module 5 until the Primary Admin has reviewed this report and approved the module.*

**Primary Admin Approval:** _________________________ **Date:** _________________________
