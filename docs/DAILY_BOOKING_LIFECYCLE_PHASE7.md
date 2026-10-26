# Daily booking lifecycle — Phase 7

## Client host Leave correction

The owner clarified that the client saw **Meeting unavailable** after the host
clicked **Leave meeting**. The page incorrectly called `endMeeting` for every
host departure, so the client correctly reacted to an unintended terminal state.
The correction separates Leave from End for client appointments: Leave unmounts
only the departing member's audio, keeps the appointment active, and offers a
normal document link back through the guarded meeting page. The left screen does
not automatically close before reentry. A subsequent terminal update removes
the rejoin offer. Explicit End retains terminal-state and provider-cleanup behavior.
Direct-call and internal host Leave semantics are unchanged by this client fix.

The new host/client regression reproduced the unintended End before the fix.
Afterward, 43 tests across five affected suites passed, along with typecheck,
scoped ESLint and production build. These are simulated UI/status boundaries,
not a new human media check. Host Leave → client stays connected → host rejoins
needs a fresh production confirmation after deployment; the earlier broad owner
acceptance does not establish that corrected host-specific case. No SQL or new
environment setting is needed for this correction.

## October 26 continuation: normal client rollout deployed

The normal client integration is deployed in production at commit `8d6b017`.
The owner applied
`20261026000100_daily_client_rollout.sql`; six bounded read-only hosted checks
passed for service availability and anonymous denial. Authenticated-role denial
is covered by the local SQL tests, not a fresh hosted session. The earlier
PGRST202 readiness result is retained as history. See
`output/daily-migration/phase7-rollout/hosted-migration-verification.json`.

New client bookings in the configured Daily org/token rollout use the shared
private/audio backend. The new SQL captures a one-time rollout timestamp so
replayed historical create events do not switch legacy appointments. The boundary
is preserved on SQL reapplication. An already assigned Daily booking stays selected
across reschedules, cancellation and retirement; it never falls back to Jitsi.
Host selection, guest page and credential endpoint now agree on that persisted
assignment. Admission, current UID, membership and post-mint checks remain required.

The new worker function discovers assigned client resources needing recovery or
retirement, with latest-generation, org, lease and backoff checks. Work is interleaved
with internal and explicit targets, still capped at three total per invocation.
The migration does not change existing booking/client records, rewrite legacy
room IDs, alter mail timing, call a provider or activate a scheduler.

A fresh real Daily API acceptance passed using candidate SQL and signed fixture
webhooks locally: one room, replay identity, host/guest selection, actual scoped
audio token, reschedule deletion/replacement and cancellation deletion. Both exact
disposable provider resources were confirmed absent afterward. There were no
media joins or emails in that local/provider check. See
`output/daily-migration/phase7-rollout/provider-acceptance.json`.

A separate production acceptance then passed through Cal.com's actual API and
the existing automatic production webhook: create, reschedule with the same
internal meeting/client, old provider room deletion, replacement generation,
and cancellation. The booking UID rotated. Replacement recovered automatically
after the initial 35-second observation window, without manual reconciliation
or database timestamp changes. This confirms eventual recovery, not immediate
reschedule availability or a running scheduler. Cancellation denied the guest
credential endpoint with 404, left no pending reminder jobs, and both exact Daily
room generations were verified absent. The labeled QA booking is cancelled;
normal booking/history records remain. See
`output/daily-migration/phase7-rollout/vendor-production-acceptance.json`.

The deployment and public login/access smoke checks passed. Actual voice quality
and received email/calendar contents were not inspected in this production run.

Cal.com's configured event type 7287892 was inspected read-only: its custom link
targets `robots-helper-two.vercel.app/guest/join`. The Robots Helper message still
uses the direct current-UID `/guest/meeting/<uid>` link. Actual received calendar
and email contents must be checked after one controlled booking. A generic join
link can show the existing email lookup; it is not claimed to be a booking-specific
one-click link. No Cal.com account, event or webhook settings were modified.

### Owner confirmation in the deployed app

1. Create a fresh labeled client booking through Cal.com. Open Robots Helper →
   Meetings → Client Meetings as an admin or assigned team member. The automated
   acceptance booking is already cancelled and cannot be used for a voice check.
2. Use **Copy Guest Link** on the booking card and open it on a separate device or
   browser as the client. When the client is waiting, the authorized host selects
   **Admit & Join Meeting**. Verify both sides hear each other, then leave/rejoin
   and End meeting. Client audio still uses its guarded join control.
3. Check received mail/calendar contents separately. Robots Helper's existing
   five-hour mail schedule is unchanged; this test does not claim immediate mail
   receipt. The generic Cal.com location can show the existing email lookup.
4. Existing production Daily credentials/org/token settings suffice; no
   per-booking ID or new provider key is needed. Do not rerun applied migrations.

Actual vendor lifecycle acceptance is complete for this labeled QA run. Human
mail/media acceptance, unattended scheduled recovery activation and usage/billing
review remain open. The successful webhook retry does not activate the scheduler.

## Original October 23 implementation record

October 23, 2026. Implemented behind the existing exact meeting and single-booking
selectors. Local verification is recorded in
`output/daily-migration/phase7/results-summary.json`. This is not a production
cutover or a new actual Cal.com vendor/email/media acceptance run.

## Implemented behavior

The signed Cal.com change handler retains the existing transactional booking,
company/timezone, notification, alias history and email-version logic. After that
transaction commits, selected bookings reconcile Daily against the **current
database state**, including duplicate/stale deliveries. Provider failure returns
503 with `bookingSaved:true`; retry does not create another client/appointment.
Unselected bookings keep their current behavior and make no Daily request.

Cancellation immediately denies new app credentials through terminal booking
state. It retires the exact current Daily room (DELETE plus GET 404). A failed
delete remains pending and retryable. Copied tokens/URLs cannot join a room after
confirmed deletion; real provider verification of this boundary remains pending.
During a provider outage, already-issued tokens/connected media cannot be revoked
solely through the app database.

Reschedule preserves internal meeting ID, linked client and old Jitsi identity.
The changed source fingerprint fences fresh credentials for the old generation.
The old Daily room is retired before replacement. The existing one-minute
post-retirement cooldown remains: an immediate delivery can return 503 while the
appointment is already saved and the old room deleted. Redelivery or the scheduled
worker resumes with one next generation. Concurrent retries use the existing
leases; retired provider names are never reused. Generation limit remains ten;
exhaustion needs review rather than silently bypassing that limit.

The original single-booking QA selector follows trusted Cal.com UID aliases across
reschedules. It cannot select a different appointment or organization. Explicit
meeting selection is also supported. The worker now covers source mismatches,
interrupted provisioning and a selected committed booking with no room yet, in
addition to Phase 6's terminal/expired cleanup. It scans at most twenty selected
meetings and processes at most three per invocation. A locked eligibility check
preserves a legitimate heartbeat that races with expiry discovery.

## Guest links and reminders

Guest lookup still uses only the current booking UID, not old aliases. If Cal.com
rotates the UID, the superseded guest link no longer resolves. A same-UID
reschedule deliberately keeps the same app link pointing at the current schedule;
its old provider room/tokens are still retired. Individual users with the same
forwarded guest capability are not independently authenticated or distinguishable.

Scheduled/waiting guests must still be admitted before obtaining credentials.
The existing guest room page and guarded POST resolve the selected current Daily
generation without a Daily login or manually entered code. End/cancel/reconnect
authorization and audio-only participant permissions remain in place.

Robots Helper email templates continue to use
`/guest/meeting/<current-booking-UID>` on the configured application origin. They
do not expose Daily room URLs/tokens. Existing confirmation due-time, five-hour
delay/cutoffs, current-version freezing/rechecks, cancellation skipping and sender
routing are unchanged. Cal.com's own confirmation/reschedule/cancellation mail is
a separate system; current event-location configuration and received messages
must be inspected during the later controlled vendor check. No new timed send or
mail receipt is inferred from the local template/SQL tests.

## SQL and operational prerequisites

Apply `supabase/migrations/20261023000200_daily_booking_lifecycle.sql` after the
Phase 6 migration. It adds service-only current-state/selector reads and extends
the two worker discovery/retirement functions. It does not rewrite business data,
alter reminder timing, start a scheduler or change production configuration.
The updated worker requires this migration; deploying it with only Phase 6 SQL
would leave worker reconciliation unavailable.

The scheduled POST setup described in Phase 6 remains required: dedicated bearer
secret, exact deployment endpoint and minute scheduling, verified on a controlled
candidate before rollout. Keep selected IDs or the single-booking selector until
cleanup is confirmed. No scheduler, provider billing/add-on or deployment setting
was activated here. With no scheduler running, webhook/authorized End retries
provide recovery, but unattended automatic recovery is not operationally proven.

## Acceptance still pending

- Owner applies the new SQL; verify hosted service availability and denied roles.
- Controlled automatic Cal.com create/reschedule/cancel delivery against the
  candidate, with current event-location and actual received mail inspection.
- Actual provider End/cancel/reschedule disconnection and old-token join denial.
- Owner/Horace host/client app audio, admission, ringing and reconnect acceptance.
- Scheduled retries and later full regression/usage/release gates.

The local tests use the real candidate PostgreSQL functions, signed fixture
webhook requests, actual guest reader/credential handler and simulated Daily
HTTP. No fresh live booking, hosted fixture, provider room, media minute or email
was created in this implementation phase. Prior Phase 4 vendor evidence stays
dated and does not close these new acceptance gates.

## Hosted SQL follow-up

The owner reports applying the Phase 7 SQL. Eight read-only checks passed:
all four service functions are available and each denies anonymous execution
with 42501. Random nonexistent scope ensured no meeting or provider mutation.
Authenticated hosted denial remains unverified; local SQL checks cover that role.
Evidence: `output/daily-migration/phase7/hosted-migration-verification.json`.
Production deployment, selector configuration, scheduled processing and real
vendor/mail/media acceptance remain pending.
