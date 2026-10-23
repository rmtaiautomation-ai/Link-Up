# Daily internal calls and lifecycle — Phase 6

October 23, 2026. Implementation is behind the existing exact organization and
meeting selectors. Production remains unchanged. The owner deferred human app
audio/calling acceptance until later; no live human pass is claimed here.

## Behavior

Instant/team/direct calls keep their existing create, duplicate/concurrent-start,
ring, answer, decline, cancel, missed-call, chat notification and meeting-tab paths.
The selected meeting page uses the Phase 5 Daily component; the guarded conference
endpoint provisions the same persisted private audio room when joining. Refresh
and repeated joins reuse the identity. An unanswered callee cannot obtain access.
No second room-creation path or provider-specific ringing implementation is added.

An authorized End action first commits the app's terminal state with the existing
compare-and-set. This blocks fresh credentials immediately. It then retires the
selected Daily room through the shared service: DELETE, followed by exact GET 404.
Daily documents deletion as the operation that removes everyone from the room:
https://docs.daily.co/reference/rest-api/rooms . No browser participant is promoted
to owner/admin to accomplish termination.

Provider failure returns a clear pending-closure error. Repeated authorized End
requests retry retirement without repeating end chat logs or notifications. The
host's local view retains its retry controls when realtime reports the app ended;
that app event alone does not confirm provider closure. Other clients retain their
existing realtime/polling terminal-state teardown. Member leave still leaves a
team/instant meeting running; host leave and either party ending a direct call use
the authorized End action.

The cleanup worker discovers only already-created Daily metadata for the exact
selected IDs, at most three rooms per request. It handles ended/canceled/declined/
missed, expired ringing and abandoned rooms, plus failed/incomplete retirements.
Terminal app state and retirement metadata persist across process crashes. The
existing retirement lease/backoff prevents overlapping deletion and drains
in-flight provisioning before deletion. No historical meetings are bulk-ended.

Discovery is followed by a locked availability recheck: activity renewed between
the scan and claim preserves an eligible overrun. Existing joined-event-only
30-second renewals, 120-second activity boundary and 45-second ringing rule remain.
This is browser-reported activity, not signed provider presence attestation.

## Database and scheduled retry setup

Apply only `supabase/migrations/20261023000100_daily_lifecycle_worker.sql` after the
two previously applied Daily migrations. It adds two service-only functions for
bounded discovery and locked eligibility rechecking. It does not copy/delete
business data, change existing meeting identities, enable a scheduler or reset
the schema. Local PostgreSQL tests execute this exact SQL, including permissions,
reapplication and recovery. Hosted application/verification remains pending.

`POST /api/cron/daily-lifecycle` requires a separate server-only
`DAILY_LIFECYCLE_CRON_SECRET` of at least 32 characters, compared in constant time.
Only this exact POST bypasses cookie login; the handler still requires its bearer.
Responses are no-store and contain counts, never room tokens or provider details.
The existing org/meeting selectors constrain both joins and cleanup. Keep pending
room IDs selected until their retirement is confirmed.

At the controlled candidate/release setup, configure a minute scheduler to POST
to that deployment's `/api/cron/daily-lifecycle` with
`Authorization: Bearer <DAILY_LIFECYCLE_CRON_SECRET>`. Keep that secret in server
environment and scheduler secret storage. Verify an authorized invocation, one
scheduled invocation and failure/retry before rollout. Existing Supabase cron/net
can be used; the booking-email job and its five-hour timing must stay unchanged.
No scheduler or environment setting was activated by this phase. Without that
setup, cleanup retries occur on authorized End; unattended expiry/retry has no
running timer and is not certified operational.

## Acceptance and limitations

Local regression covers actual SQL with simulated provider transport, handler
authentication, selected End orchestration, retry-visible UI, internal call/team
actions, existing duplicate guards, expiry/overrun and audio access rules. Final
counts and quality results are in `output/daily-migration/phase6/results-summary.json`.
These checks do not certify physical ringing, remote audio quality, real provider
disconnection latency, or old-token rejection by the live Daily service.

Already-issued tokens can remain usable during a provider outage until the room
is actually deleted or their entry window expires. Local terminal state alone
cannot remotely stop an unavailable provider. Connected participants are not
forced out merely because their short entry token expired. Therefore real
provider end/old-token reentry verification, hosted migration verification,
scheduled retries and the owner's two-device app test remain acceptance gates.
No paid features, new media joins, Cal.com bookings or production deployment were
performed for this local phase. Full client reschedule/link/email work is Phase 7.

## Hosted migration follow-up

The owner reports applying the Phase 6 SQL. Four subsequent read-only checks
passed: both functions are available to the service role and reject anonymous
execution with 42501. Random nonexistent organization/meeting IDs ensured no
business data or provider resources changed. A real authenticated hosted-user
denial test was not performed; that grant boundary remains covered locally.
See `output/daily-migration/phase6/hosted-migration-verification.json`. Scheduled
retry setup, real provider termination and human app acceptance remain pending.

Phase 7 extends the worker to reconcile source changes and interrupted/missing
provisioning. Its updated code additionally requires the Phase 7 migration; see
`DAILY_BOOKING_LIFECYCLE_PHASE7.md`. The dated Phase 6 verification above does not
verify that newer SQL or activate scheduled processing.
