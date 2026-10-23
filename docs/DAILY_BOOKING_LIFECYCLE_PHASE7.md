# Daily booking lifecycle — Phase 7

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
