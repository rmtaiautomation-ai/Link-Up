# Daily operations and verification — Phase 8

Phase 8 covers scheduled recovery, usage review and regression acceptance. The
client/internal rollout is already deployed; this document does not certify all
Phase 8 gates as passed. Keep automatic, provider, dashboard and owner evidence
separate in `output/daily-migration/phase8/`.

October 26 operational result: the owner configured Vercel, applied the dispatch
migration/private Vault setup and activated the minute job. Service access and
anonymous denial passed. Actual cron history and distinct HTTP 200 responses were
observed. A bounded live acceptance used one labelled Mike/Rommel-hosted QA room,
zero media joins, and no invitations: one timer tick preserved the active room;
a later tick retired it after End, and Daily GET returned 404. The ended QA record
and retired identity remain in history; no pending QA resource is left.
See `scheduler-live-acceptance.json` and `scheduler-readiness.json`.

The owner Overview image shows 26 sessions, 186 of 10,000 included minutes used,
reset Nov 01, zero active sessions/participants and zero displayed cloud recording
and streaming usage. It does not show billed audio/video category or charges.
Local analytics estimated 185.717 completed minutes, consistent after rounding.
Full Phase 8 closure still needs the remaining manual/billing evidence and resolution
or explicit acceptance of the unrelated Drive-dependent regression failures.

## Permanent scheduler setup

The existing Vercel POST worker processes at most three selected meetings per
invocation. Use the existing Supabase `pg_cron`/`pg_net` approach used for booking
emails; no change to email scheduling or five-hour delivery timing is required.
References: [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart),
[pg_net](https://supabase.com/docs/guides/database/extensions/pg_net),
[Vault](https://supabase.com/docs/guides/database/vault).

1. Run `node scripts/prepare-daily-lifecycle.mjs`. It reuses a valid existing secret
   or generates one permanent `DAILY_LIFECYCLE_CRON_SECRET` in ignored `.env.local`.
   It also prepares ignored
   `test-results/daily-phase8-private/CONFIGURE_DAILY_LIFECYCLE_VAULT.sql`.
   Never commit, paste into chat or include the private file in a report.
2. Copy the local secret to the Production environment for the Robots Helper
   Vercel project and redeploy. Existing Daily key/domain/org/token rollout
   variables stay in effect. Local `.env.local` alone does not configure Vercel.
3. In the intended Supabase project's SQL Editor, apply
   `supabase/migrations/20261027000100_daily_lifecycle_dispatch.sql` after the
   existing rollout migrations. Existing Vault and `pg_net` must be enabled.
   This adds a protected dispatch ledger and functions; it does not activate cron.
4. Run the private Vault setup file in that same SQL Editor. It upserts only the
   two named Daily lifecycle settings; duplicate names fail for review.
5. Run `node --use-system-ca scripts/check-daily-lifecycle.mjs --dispatch`.
   Wait for the HTTP response, then run without `--dispatch`. Check the health
   outcome is `completed` or investigate `retry_pending`; queuing is not success.
6. Only after the endpoint responds correctly, run
   `supabase/ops/ACTIVATE_DAILY_LIFECYCLE_SCHEDULER.sql`. This creates/updates only
   `robots-helper-daily-lifecycle` every minute. Reapplying does not duplicate it.
7. Wait through an actual minute boundary and run
   `supabase/ops/CHECK_DAILY_LIFECYCLE_SCHEDULER.sql`. Record a distinct scheduled
   request and its real HTTP outcome. Do not call this operational until observed.

The dispatcher pins the exact production URL, loads its bearer from Vault and
stores only a pg_net request ID and dispatch timestamp. The health function is
service-only, exposes ten recent outcomes and validates only worker counts.
`retry_pending` means a provider operation needs another pass; it is not a clean
completion. `401` indicates configuration mismatch; `503` indicates worker setup,
storage or execution failure. Timeouts are separate from HTTP success. If pg_net
has expired a response, report `response_unavailable`, never infer success from
`cron.job_run_details`. Seven days of this job's request IDs are retained. This
does not prune shared cron or email history. Provider details, tokens and HTTP
headers are absent from shared diagnostics.

Pause with `supabase/ops/PAUSE_DAILY_LIFECYCLE_SCHEDULER.sql`. This affects only the
Daily job; an already queued HTTP request can still finish. Resume by rerunning
activation after checking configuration. Rotate the secret in both Vercel and
Vault together and redeploy before resuming. Never disable endpoint authorization.

## Recovery acceptance

Verify protected POST access, organization selection, bounded batches, overlapping
workers, exact provider identity deletion, lost completion recovery and retry
backoff. Keep ended/cancelled bookings and clients in business history. Source
changes retire the old room before replacement and respect the existing cooldown.
Active meetings and recent legitimate overruns remain available; temporary host
Leave in client meetings must not end the appointment. An expired activity lease
is not equivalent to verified provider presence.

The migration/tests simulate only pg_net/Vault/cron transport locally; those tests
do not establish that a hosted timer ran. Production activation requires the
matching secret, applied SQL and actual scheduled HTTP outcome above.
The October 26 live acceptance supplies that separate timer/provider evidence; it
does not turn the local extension stubs into a real scheduler test.

## Weekly usage review and bounded test batches

Run `node --use-system-ca scripts/daily-usage-report.mjs` (Node 22.18+). The default
interval is this UTC calendar month through now. Optional `--from ISO --to ISO
--out path.json` selects an explicit interval. Requests are read-only, at most
twenty pages of one hundred sessions, with a fifteen-second per-request timeout.
Only aggregate counts/minutes are written; participant names/IDs and credentials
are not retained. The API sums completed connection durations, including rejoin
connections; it excludes ongoing and missing data, clips the requested interval,
and reports an incomplete page scan as a review item. Sessions that began before
the requested interval are excluded. Never treat this as an invoice or balance.
The app-room name pattern can also include controlled QA rooms; its subtotal is
not claimed to be production-only usage.
See [Daily session analytics](https://docs.daily.co/reference/rest-api/meetings).

An authorized owner/admin checks Daily Billing weekly and before/after each live
test batch. Record: actual period, included allowance, used/remaining minutes,
audio-only versus video categories, add-on products and actual/pending charges.
Compare reporting timestamps before interpreting a difference. Actual totals and
classification remain unverified without that dashboard/invoice observation.
Current rate/allowance terms must be checked against the account and
[Daily pricing](https://www.daily.co/pricing/video-sdk/), not hard-coded into the
analytics script. Do not infer a zero bill from a zero estimate or expect a hard
spending cap. No paid feature is activated by this phase.

Use `output/daily-migration/phase8/USAGE_REVIEW.md` for the owner's observations.
Flag unexpected growth or product categories for investigation. No automatic
termination of legitimate calls is driven by this estimated counter.

## Remaining verification and evidence

Run the configured automated suites and browser regression sequentially because
legacy fixture cleanup targets the QA namespace. Keep baseline failures and any
unrelated external credential issues separate from Daily outcomes. Browser tests
that stub Jitsi/provider transport are navigation/access checks, not fresh Daily
media or billing evidence. Use no live media in the default regression run.

Retain owner-confirmed new booking routing, two-way client audio, host/client
leave/rejoin and original Cal.com confirmation email details. A saved calendar
event, changed-message contents and post-End link reentry are not established by
the original email screenshot. The module's final in-app three-person 30-minute
team call, device/browser scope, network recovery and actual dashboard usage still
need matching evidence or an explicit owner scope decision. Earlier provider-only
trials are feasibility evidence, not a new final app run.
