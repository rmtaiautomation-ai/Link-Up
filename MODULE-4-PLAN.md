# Robots Helper — Module 4 Build Plan

**Chat & Conversations** · Builder: Rommel · Primary Admin / Approver: Horace · Plan date: 2026-09-07
Status: **BUILT AND TESTED — pending Primary Admin approval** (see docs/MODULE-4-COMPLETION-REPORT.md)

Governing rule, unchanged:
**Build → Test → Fix → Retest → Pass → Submit Report → Primary Admin Approval → Next Module**

---

## 0. What Module 4 actually is

One sentence: *a simple internal chat — one conversation per person and one per team — where
messages send with Enter, arrive without a refresh, can be reacted to, edited, deleted,
attached to and spoken aloud (Horace only), inside a distinct dark conversation box framed by
a teal surround, proven secure by attacking the backend with real users' tokens.*

This is the largest module so far. Modules 1–3 were roughly one concern each; Module 4 is
seven (schema, realtime, media recording, file storage, transcription, speech, offline).
It is therefore built in phases with **three checkpoints** where working software is shown
before the next layer is added.

It does **not** build: Jitsi, meeting lobby, Cal.com, client CRM/pipeline, meeting recording,
Google Drive folder organisation, global search, the notification engine, admin settings,
or the invitation workflow (spec §41). Threads, nested replies, extra channels
(General/Announcements/Random…), and a Read/Seen indicator are excluded **by design**, not
deferred (§1, §3, §23, §28).

### Decisions confirmed with Rommel (2026-09-07)

| Question | Answer |
|---|---|
| Attachments: spec §11 says 100 MB, Supabase Free hard-caps uploads at **50 MB** (1 GB total) | Build the full mechanism with the cap as **one constant** (`MAX_ATTACHMENT_BYTES`). Ships at 50 MB today; becomes 100 MB by changing one number if Horace approves Supabase Pro ($25/mo). Rejection path built and tested now. Recorded as an open item for Horace in the report. |
| Voice transcription (spec §19) | **Browser-native speech recognition** — runs during recording, no API key, no bill, no audio leaving the machine. Chrome/Edge only (which is what Playwright already runs). Documented cost: **$0**. |
| Teal surround (spec §5/§34/§36) | **Chat screen only.** The recently-settled home page, cards and top bar are untouched. |
| Delivery shape | **Phased, three checkpoints** (see §11). |

---

## 1. What already exists — reused, not rebuilt

| Asset | Location | Module 4 use |
|---|---|---|
| `conversations` / `conversation_participants` / `messages` tables | migration `20260902000100` | The spine already exists. Module 4 **extends** them; it does not create them. |
| `is_conversation_participant(uuid)` SECURITY DEFINER helper + the recursion fix it exists to prevent | migration `20260902000300` | The single read gate for every chat table. Extended (not replaced) to understand team conversations. |
| `has_permission()`, `current_permissions()`, `is_org_member()`, `shares_active_org()`, `team_org_id()`, `presence_for()`, `log_audit()` | migrations `…000200`, `…000300`, `20260902000100` | Authorization, presence and audit — all already SECURITY DEFINER, all reused verbatim. |
| **`accessibility.read_aloud` permission — already exists and is already invisible** | `20260825000600` (`hidden = true`) | Spec §15 is largely *already built*: Primary Admin holds it by default, Administrator's explicit list omits it, `permission_is_visible()` keeps it out of every non-holder's response. Module 4 adds the feature, not the permission model. |
| `audit_log` + `log_audit(p_org_id, p_action, p_target_type, p_target_id, p_metadata)` | `20260825000100/000300` | Spec §22's admin-deletion record. `actor_user_id` comes from `auth.uid()`, never an argument. |
| **Column-permission trigger pattern** (`enforce_member_column_permissions`, `enforce_team_column_permissions`) | `20260826000100`, `20260904000100` | Proven twice. Module 4's third instance governs `messages`: who may touch `body` vs `deleted_at`. |
| `ActionResult`, `describeActionError` (only SQLSTATE 42501 reaches the user), the session-client-never-service-role rule, zod at the boundary, `log_audit` + `revalidatePath` | `lib/members/errors.ts`, `lib/teams/actions.ts` | Every Module 4 server action copies this shape exactly. |
| `getAccessState()` → `{viewer, membership:{orgId, role, permissions[]}}` | `lib/auth/access.ts` | Server-derived org and permissions. The client never supplies an `org_id`. |
| `Button` (`min-h-12`), `Field`, `Alert` (`role="alert"`), `PersonAvatar`, `RoleBadge`, `icons.tsx`, `formatRelativeTime` | `components/`, `lib/dashboard/format.ts` | The composer, message list and rails are assembled from these. |
| `getRecentChats()` — already written, never wired to a page | `lib/dashboard/queries.ts:89` | The home Chats card currently shows a hard-coded `SAMPLE_CHATS`. Module 4 replaces it with this existing query. |
| `buildWorld()` (2 orgs, 6 users, 2 teams), the `makeNarrowMember` idiom, `dev_purge_test_data()` | `tests/policy/fixtures.ts`, `supabase/seed/dev_teardown_helper.sql` | Chat policy tests plug straight in. |
| `VIEWPORTS`/`THEMES`, `setTheme`, `assertNoHorizontalOverflow`, `assertTypeFloor`, the 44×44 + accessible-name loops | `tests/e2e/responsive.spec.ts`, `dashboard.spec.ts` | Copied for the chat e2e. |

**What does not exist at all:** Supabase Storage (no buckets, no policies, no calls anywhere),
Supabase Realtime (no channels, no publication), reactions, attachments, voice, edit/delete.
Those four are built from zero.

## 2. The three real architectural tensions (resolved before any code)

**2.1 "Deleted messages disappear completely" (§21) vs. no-hard-deletes (Module 1, Rule 4).**
`DELETE` is revoked from `authenticated` on every business table, deliberately, and the
Module 4 spec simultaneously demands both that a deleted message vanish (§21) *and* that an
admin deletion leave an audit record naming the message (§22). Both are satisfied by
**soft delete**: `messages.deleted_at` is set, and the RLS SELECT policy filters
`deleted_at is null`, so the row becomes unreadable to **everyone including its own author** —
it is gone from the product in exactly the way §21 asks — while the audit trail §22 requires
survives underneath, readable only through `org.view_audit_log`. No `DELETE` grant is
introduced anywhere. *This is the recommended reading and is flagged for Horace explicitly.*

**2.2 The chat tables are currently, deliberately, write-proof.**
Module 2 revoked `insert, update, delete` on `conversations`, `conversation_participants` and
`messages`, added `verify.sql` checks asserting that, and wrote a whole
`dashboard.test.ts` describe block proving *no write path exists*. Module 4 must grant writes —
so **those Module 2 tests and verify.sql arms will start failing, correctly**. They are
updated deliberately in Phase 1, and the completion report explains the change rather than
letting it look like a regression. Nothing is silently deleted: the Module 2 assertions become
"writes are possible **only** through the participant-gated policies", which is a stronger claim.

**2.3 Team access must be live, not a snapshot.**
Spec §30 requires that removing Ivan from a team costs him access to that team's chat
*immediately*, and §27 says team access follows the team's authorization rules. So a team
conversation's membership is **never** stored in `conversation_participants`; it is computed
live from `team_members` at every read. `is_conversation_participant()` is extended to branch
on conversation kind. Because that function is already load-bearing for Module 2's dashboard,
its existing behaviour for direct conversations is left byte-identical and Module 2's chat
tests are re-run as a regression gate.

## 3. Data model

### Extended tables

**`conversations`** — add `kind conversation_kind not null default 'direct'`,
`team_id uuid references public.teams(id)`, a check constraint binding the two
(`kind='team'` ⟺ `team_id is not null`), a **partial unique index on `team_id` where
`kind='team'`** (spec §28: exactly one conversation per team), and the `org_id` index that
was never created.

**`messages`** — add `kind message_kind not null default 'text'`, `edited_at timestamptz`
(stored, **never rendered** — §20 forbids an "Edited" label), `deleted_at timestamptz`,
`deleted_by uuid references public.profiles(id)`.

### New tables

| Table | Purpose | Key columns |
|---|---|---|
| `message_reactions` | Spec §13 | `message_id`, `user_id`, `emoji`, `created_at`, `removed_at` — PK `(message_id, user_id, emoji)`; a **check constraint pins `emoji` to the eleven approved characters**, so an unapproved emoji is rejected by the database, not by the UI |
| `message_attachments` | Spec §11/§42 | `id`, `message_id`, `storage_path`, `file_name`, `mime_type`, `byte_size`, `created_at` |
| `voice_messages` | Spec §17–19/§42 | `id`, `message_id` **unique**, `storage_path`, `duration_seconds`, `transcript text`, `transcript_status`, `created_at` — kept 1:1 and separate so `messages` stays narrow, matching §42's separate "voice messages" and "voice transcripts" structures |
| `message_deliveries` | Spec §23 | PK `(message_id, user_id)`, `delivered_at`. Written by the **recipient's** client when the realtime event lands. Sender sees `✓ Sent` with zero rows, `✓✓ Delivered` with one or more. **This is not a read receipt** — it records arrival at a device, never that anyone opened or looked at it, and no "Seen" is ever derived from it (§23) |

Enums: `conversation_kind` (`direct`,`team`), `message_kind` (`text`,`voice`),
`transcript_status` (`pending`,`ready`,`failed`,`unsupported`).
Reactions use `removed_at` rather than a row delete, consistent with Rule 4.

### New permission key

`messages.delete_any` — held by the Primary Admin by default (who receives every key by
construction), absent from the Administrator default list, grantable per-member. Spec §22/§44.

### Functions and triggers

- `open_direct_conversation(p_other_user_id uuid) → uuid` — SECURITY DEFINER, find-or-create.
  Rejects unless `shares_active_org(p_other_user_id)`. **`conversations` and
  `conversation_participants` keep their INSERT revoked** — all creation flows through here,
  so there is exactly one attackable surface, and one place to test.
- `team_conversation_id(p_team_id uuid) → uuid` — SECURITY DEFINER, find-or-create for an
  active member of a non-archived team (§28/§29).
- `is_conversation_participant(uuid)` — **replaced in place**: direct → existing participant
  row; team → active `team_members` row (`removed_at is null`). Direct behaviour unchanged.
- `enforce_message_column_permissions()` — BEFORE UPDATE on `messages`, the third use of the
  established pattern: `id`/`conversation_id`/`sender_id`/`created_at`/`kind` frozen for
  everyone; `body`+`edited_at` require `auth.uid() = old.sender_id`; `deleted_at` requires
  sender **or** `has_permission(org,'messages.delete_any')`; anything else raises `42501`.
- `read_aloud_message(p_message_id uuid) → text` — SECURITY DEFINER. Returns the text (or the
  voice transcript) **only** if the caller is a participant *and* holds
  `accessibility.read_aloud`; otherwise `42501`. This is what makes spec §15's
  "the backend permission must also prevent unauthorized use" a testable claim rather than a
  hidden button.

### Realtime

`alter publication supabase_realtime add table messages, message_reactions, message_deliveries;`
Subscriptions run on the user's own token so Row Level Security applies to the stream, and a
policy test proves a **non-participant subscribed to the table receives nothing** (§43).

### Storage

One **private** bucket, `chat-attachments`, path `<conversation_id>/<message_id>/<file>`, with
`storage.objects` policies keyed on `is_conversation_participant(<first path segment>)`.
Storage policies live outside the `public` schema revokes and are written explicitly.

**Upload flow (spec §12 — "do not trust the filename extension alone"):** the client sends
name, size, declared type and the file's **first bytes** to a server action, which checks the
size cap and sniffs the real magic bytes against an executable blocklist (PE/`MZ`, ELF,
Mach-O, shebang scripts, `.lnk`, archive-wrapped binaries) and only then returns a **signed
upload URL**. Without server approval there is no URL, so the check cannot be skipped by the
client. Rejections surface as `This file type isn't allowed.` / `File is larger than N MB.`
and never a stack trace (§12/§40).

## 4. Interface

Route `/chats` (replacing `ComingSoon`), spec §2/§3:

- **Rails** — `PEOPLE` (every active member, **once**, even across many teams — reuses Module 3's
  grouped query) and `TEAMS` (active teams the viewer belongs to). Presence rendered as
  **text** via the existing `PRESENCE_LABELS`, never a bare dot (§26).
- **Conversation box** — a distinct bordered panel: near-black surface, white message text,
  visible border, generous internal spacing, clear separation between messages, sender name
  always shown so identity never depends on colour (§4/§6). One chronological stream, no
  threads (§3/§25), ordered by the **server's** `created_at` (§25).
- **Composer** — bordered, `Type your message…`, with exactly four functions: text,
  attachment, microphone, Send (§10). **Enter sends, Shift+Enter newlines**, and the visible
  Send button does the same (§9).
- **Message actions** — Read Aloud (holders only), Copy, Edit, Delete, React. **No Reply** (§14).
- **Empty state** — `Start a conversation with <name>` plus the composer, nothing else (§31).
- **Offline** — a text "Offline" indication, automatic reconnect, the draft preserved in
  local storage, and unsent messages queued and retried rather than lost (§39).

### Width, and the one shell change (spec §33)

The app shell centres content at `max-w-4xl` (896px), so a 70%-of-screen conversation cannot
fit inside it. `app/(app)/layout.tsx`'s `<main>` drops its `max-w-4xl`, and each existing page
gains `mx-auto w-full max-w-4xl` on its own top-level element — a one-line change per page,
no CSS breakout hacks, every current screen pixel-identical. `/chats` then chooses a wide
container so the conversation column lands at **~70% of viewport at 1440px**, asserted
numerically in the e2e suite rather than eyeballed. Module 3's lesson applies: this touches
the shell, so `dashboard.spec.ts`, `topnav.spec.ts` and `responsive.spec.ts` are re-run in the
same phase.

### Colour (spec §5/§34/§35/§36) — additive only

New `--color-chat-*` tokens (near-black surface, white message text, muted timestamp, border)
and a teal `--color-chat-app-*` surround, declared as literal hex in **all three** theme blocks
in `app/globals.css` — because `tests/design/contrast.test.ts` parses `:root` and
`:root[data-theme="dark"]` and asserts both themes define an identical token set. New `PAIRS`
entries measure message text on the chat surface (4.5:1), muted timestamps (4.5:1), and the
box border against the teal (3:1). In dark mode the surround stays a *different* dark tone
than the box so the frame is still visible (§35). No existing token changes value, so nothing
already approved shifts.

## 5. Server actions — `lib/chat/actions.ts` (new)

Same shape as `lib/teams/actions.ts`: `"use server"`, session client only, zod at the
boundary, `ActionResult`, `describeActionError`, `log_audit`, `revalidatePath`.
`sendMessage`, `editMessage`, `deleteMessage` (own), `adminDeleteMessage`
(+ `log_audit('message.admin_deleted', …)` — §22), `toggleReaction`,
`requestAttachmentUpload`, `attachToMessage`, `sendVoiceMessage`, `markDelivered`,
`readAloud`. Authorization lives in the database; the actions add none.

## 6. What Module 4 will NOT build

Threads/nested replies (§3) · Reply action (§14) · Read/Seen status (§23) · extra team channels
(§28) · permanent message deletion (Rule 4) · Jitsi, meeting lobby, client guest access,
Cal.com, client CRM/pipeline, meeting recording, Drive folder organisation, global search,
advanced notifications, admin settings, invite-by-email/invite links (§41). Anything requested
mid-build that lands here goes to `LATER-MODULES.md` with a date.

## 7. Testing — how each claim is proven (§43/§46)

| Claim | Proof |
|---|---|
| Private conversation isolation | A non-participant, with their **own real token**, reads zero rows of the conversation, its participants and its messages — and a direct insert into it is rejected |
| Team conversation authorization | An active team member reads it; a member of the same org who is *not* on the team reads zero rows |
| Removed member loses access immediately (§30) | Remove from team → the *same still-valid token* now reads zero rows of that team's chat, while their other team's chat still reads fine |
| Realtime respects RLS | A non-participant subscribed to `messages` receives no payload for a conversation they cannot read |
| Backend rejects unauthorized edits/deletes | A second user attacks another's message: edit rejected `42501`, delete rejected, row re-read to confirm it is untouched |
| Admin deletion + audit (§22) | Primary Admin deletes another's message → it is unreadable to everyone, and an `audit_log` row records message, conversation, actor and time |
| Read Aloud restriction (§15) | `demo.member` calls `read_aloud_message()` **directly over the API** with their own token → `42501`; the key never appears in their `current_permissions()`; no disabled control exists in the DOM |
| Attachment limits (§11/§12) | Over-cap file rejected with the plain message; a renamed executable (`virus.exe` → `.pdf`) rejected on **magic bytes**, not extension |
| Organization isolation (§27) | Org B's administrator reads zero of Org A's conversations and cannot insert into them |
| Realtime delivery (§24) | **Two live browser contexts**: A sends, B's page shows it with no reload and no manual refresh |
| Enter / Shift+Enter / Send (§9) | Real keyboard events in the browser, not a click on a stub |
| ~70% desktop width (§33/§46) | The conversation box's measured width at 1440px is between 60% and 75% of the viewport |
| Offline (§39) | `context.setOffline(true)` → indicator appears, typed draft survives, message sends after reconnect, nothing silently lost |
| Primary Admin protection still holds (§44) | Module 1's three core Horace checks re-run **after** chat mutations |
| Regression (§45) | Module 1, 2 and 3 suites re-run in full, plus typecheck, lint and production build |

## 8. Files

**New:** `MODULE-4-PLAN.md`, `docs/MODULE-4-SPEC.md`, `docs/MODULE-4-COMPLETION-REPORT.md`,
`supabase/migrations/20260907000100_chat_schema.sql`, `…000200_chat_rls_and_grants.sql`,
`…000300_chat_functions_and_triggers.sql`, `…000400_chat_storage_and_realtime.sql`,
`supabase/seed/module4_sample.sql`, `lib/chat/{actions,queries,types,files}.ts`,
`app/(app)/chats/` (page + `ConversationView`, `Composer`, `MessageRow`, `ReactionMenu`,
`VoiceRecorder`, `AttachmentButton`, `ReadAloudButton`, `ChatRails`, `OfflineBanner`),
`tests/policy/chat.test.ts`, `tests/e2e/chat.spec.ts`.

**Modified:** `app/globals.css` (additive tokens), `tests/design/contrast.test.ts` (new pairs),
`app/(app)/layout.tsx` + every page's container class (the width change), `app/(app)/page.tsx`
(Chats card → real `getRecentChats()`), `components/dashboard/Team.tsx` (its dead Chat button
now links to the conversation), `supabase/verify.sql` **and** `tests/policy/dashboard.test.ts`
(the deliberate write-path change, §2.2), `supabase/seed/dev_teardown_helper.sql` (purge the
new tables — otherwise teardown breaks on foreign keys), `scripts/seed-demo-users.mjs` (grant
`accessibility.read_aloud` to `demo.admin` **for evidence screenshots only**, noted in the
report so it is never mistaken for a production grant), `supabase/RUN-IN-SQL-EDITOR.sql`,
`README.md`, `LATER-MODULES.md`.

**Not touched:** auth, Module 1/2/3 migrations (forward-only), the top bar and home card design.

## 9. Known risks

| Risk | Handling |
|---|---|
| **A migration is written but never applied to the live database** — this exact failure hid a real security hole through all of Module 3 | Phase 1 ends by running the Phase 2 policy tests against the live database. A migration is not "done" because the file exists; it is done when an attack test that *should* fail, fails. |
| Changing `is_conversation_participant()` breaks Module 2's dashboard | Direct-conversation behaviour left byte-identical; `dashboard.test.ts` is the regression gate and runs before anything is built on top |
| Granting writes looks like a security regression | Deliberate, explained in §2.2, and the Module 2 assertions are *strengthened* rather than removed |
| Realtime may leak rows past RLS if the channel isn't authenticated | Treated as a test to pass, not an assumption — a non-participant subscriber must receive nothing |
| 1 GB total storage on the free plan | ~10 large files. Voice messages compete for the same GB. Flagged to Horace with the 50 MB cap decision |
| Browser transcription is Chrome/Edge-only | Recorded as a documented limitation; `transcript_status = 'unsupported'` is a first-class state, and audio always remains playable (§18) |
| Voice/media tests are flaky in CI | Fake media device flags scoped to the chat spec via `test.use()`, never the global Playwright config |
| The module is large enough to drift from spec | Three checkpoints (§11), each ending in a demo rather than a status claim |

## 10. Cost

$0. Browser speech recognition and speech synthesis are free and local; Supabase Realtime and
Storage are inside the existing free plan. The **only** money question is the optional
Supabase Pro upgrade ($25/mo) if Horace wants the literal 100 MB attachment ceiling.

## 11. Build sequence

| Phase | Work | Done when |
|---|---|---|
| **0** | Commit this plan; transcribe the spec to `docs/MODULE-4-SPEC.md`; update `README.md` + `LATER-MODULES.md` | Files in repo |
| **1** | The four migrations + `verify.sql` arms + regenerate `RUN-IN-SQL-EDITOR.sql`; **Rommel applies them in the Supabase SQL editor** | `verify.sql` all PASS **and** the Phase 2 attack tests behave differently than before — proof it really applied |
| **2** | `tests/policy/chat.test.ts` written **first**; update `dashboard.test.ts` + `verify.sql` per §2.2 | Every negative test fails to do the bad thing; suite green |
| **3** | `lib/chat/{queries,actions}.ts`, zod at the boundary | `typecheck` clean; each action returns `ActionResult` |
| **4** | Chat tokens + `/chats` UI: rails, conversation box, composer, send, realtime, ordering, delivery status; shell width change | Text chat works end to end, live |
| **✅ CHECKPOINT 1** | **Demo: send a message in one window, watch it land in another. Permissions attacked and holding.** | Rommel reviews look and behaviour before more is built |
| **5** | Message actions: edit (no "Edited" label), own-delete, admin-delete + audit, copy, reactions, Read Aloud | Actions work; audit row proven; non-holders have no Read Aloud in the DOM |
| **✅ CHECKPOINT 2** | **Demo: reactions, edit/delete, admin deletion with its audit record, Read Aloud as Horace.** | Reviewed |
| **6** | Attachments (signed-URL + magic-byte gate + size cap) and voice (record → stop → preview → send/discard → playback + transcript) and offline handling | Rejections show plain messages; voice round-trips with a transcript |
| **✅ CHECKPOINT 3** | **Demo: send a file, get an executable rejected, record and send a voice message, go offline and recover.** | Reviewed |
| **7** | Responsive 375/768/1440 × light/dark, a11y, 44×44, keyboard, contrast pairs, the 70% width assertion | Clean at all three widths, both themes |
| **8** | `tests/e2e/chat.spec.ts` incl. the two-context realtime test; update `dashboard.spec.ts`; `module4_sample.sql`; extend `dev_purge_test_data` | e2e green; screenshots captured |
| **9** | Full regression (`typecheck`, `lint`, `build`, `npm test`, `npm run test:e2e`) → `docs/MODULE-4-COMPLETION-REPORT.md` in the §48 format | Every report row a real result; zero known failures |

## 12. Immediate next actions (after approval)

1. Transcribe the spec into `docs/MODULE-4-SPEC.md` so the plan and report can cite sections.
2. Write the four migrations; Rommel applies them in the Supabase SQL editor.
3. Write `tests/policy/chat.test.ts` **first** and watch the attack tests fail before the
   policies exist — the check that Module 3 taught us not to skip.
4. Build to Checkpoint 1 and stop for review.

---

**Builder:** Rommel · **Plan status:** built and tested, pending Primary Admin approval
