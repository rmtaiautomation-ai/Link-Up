# Robots Helper — Daily Migration and Optional Screen Sharing Report

**Prepared for Horace · October 27, 2026 · Asia/Manila**

**Current status: optional screen sharing and attachment auto-refresh deployed.
Phase 5 production screen-sharing and cleanup checks passed.**

## October 27 follow-up: optional screen sharing and attachment updates

Following Horace's clarification, meetings remain audio-first and now have an
implemented optional Share screen / Stop sharing control in the deployed app.
Room settings, entry tokens and SDK guards permit microphone audio plus screen
video; cameras and tab/system audio remain blocked. The control is available in
the shared Daily member/guest room component and starts capture only when clicked.
No new environment variable, database migration or paid upgrade is needed.

The follow-up's Phase 4 live Daily test passed: both sharing directions produced
decoded video frames, audio RTP continued, stopping a share preserved audio, and
guest Leave/rejoin preserved the host's active share. End stopped local capture,
blocked fresh access and deleted the exact QA rooms. This used real Daily transport
and the actual room UI/SDK with isolated local SQL, synthetic microphones and native
automated QA-tab capture. It was not a deployed-app human test. Cancellation and
source-ended events were simulated; physical phones and other browser engines
were not represented as tested. All temporary rooms from the short prior attempts
and final run were removed.

The combined affected regression passed **401/401 tests across 20 files**, plus
typecheck, scoped lint and production build. These overlap prior focused counts.
The attachment auto-refresh fix passed a two-window local browser test with a lost
ready notification, delayed metadata and zero page reloads. It is now deployed,
but does not turn the earlier real Drive OAuth/file/voice test failures into passes.
Those remain outstanding findings; text-to-Drive retains its owner-confirmed status.

Read-only usage analytics increased from **221.850 to 224.317 estimated completed
participant-minutes**, across 28 to 31 completed sessions during the check interval.
This is an account-wide estimate, not a new invoice or exclusive QA attribution.
The existing minute cleanup job remained active with successful recent HTTP results.
No cleanup configuration, billing setting, production booking or membership changed.

The original supplied US$0.00 billing estimate below remains historical. Daily's
[pricing](https://www.daily.co/pricing/video-sdk/) includes 10,000 monthly
participant-minutes; screen-video use classifies a session at the video rate if
usage becomes billable. No paid upgrade or billing change was authorized or made.

Phase 5 then verified the actual deployed Robots Helper meeting page and hosted
authorization using two disposable QA accounts in a QA-only team. Both directions
of native QA-tab screen sharing produced decoded video, microphone audio continued,
and Stop ended the capture. Host End blocked fresh entry with HTTP 410 and removed
the Daily room, confirmed by GET 404. Cameras and shared tab/system audio remained
off; the browsers reported no runtime errors. Synthetic microphones and automated
tab selection were used, so this does not claim a human speech-quality check or
manual screen-picker/device coverage.

The 46-second media-test window was bounded. All exact QA accounts, membership,
team, conversation/call-log, meeting and token metadata were removed and independently
checked. The cleanup initially encountered the generated team-conversation dependency;
that QA-only dependency was removed before its parent team. No existing business
records were removed. The minute worker remained active with successful HTTP results.

Latest read-only usage: **32 completed sessions and 224.717 estimated completed
participant-minutes**. This remains an account-wide analytics estimate, not an invoice.
No new environment variable, SQL migration, billing change or scheduler change was
needed for the release.

Application release: **`1288d3929eadca5460db20f8e003f214c3c4e56c`**.
[Successful Vercel deployment](https://vercel.com/ells-projects-d87f5258/robots-helper/DkM6uTKz4qJZFjs5sREJznXSyK29).
See [Phase 4 evidence](../daily-screen-sharing/phase4/README.md),
[Phase 5 production results](../daily-screen-sharing/phase5/README.md) and
[live production evidence](../daily-screen-sharing/phase5/production-meeting-check.json).
**Daily migration completion does not constitute Horace's final approval of the
entire Module 12 production audit.**

## Original audio migration closeout — preserved scope and observations

The following sections retain the deployed audio-only delivery and its original
evidence. The follow-up above describes the newer local candidate and takes
precedence for current release status; it does not retrospectively alter those tests.

New incoming bookings now use Daily inside Robots Helper. Direct calls, team/group
meetings and client appointments share the Daily audio backend. The owner confirmed
working two-way audio, client/host leave and rejoin, meeting closure, and the final
three-person group call. Scheduled cleanup and recovery are active and passed a
real production timer test.

The owner accepted the displayed usage and current billing estimate. Older Jitsi
bookings are historical test records requiring no migration. Text-to-document
saving in Google Drive is owner-confirmed working. Chat attachment transfer is
outside this delivery; its separate regression findings remain recorded.

## 1. Delivered behavior

| Area | Delivered result |
|---|---|
| Calls and meetings | Normal direct calls, instant meetings and team meetings use Daily for the configured organization. Existing incoming ringing, answer/decline and meeting navigation remain integrated. |
| New client bookings | Cal.com's existing signed webhook saves the appointment and provisions its own private Daily room. Host and guest resolve the same assigned provider. |
| Client admission | The client follows the Robots Helper guest link. An authorized host uses **Admit & Join Meeting**; existing waiting/admission checks remain in place. No separate Daily account or room code is needed. |
| Leave and End | In client appointments, **Leave Meeting** disconnects only that participant and permits guarded reentry while active. **End Meeting** closes the appointment for everyone. |
| User experience | Internal accepted calls and Start/Join entry connect automatically, with calling/connecting feedback. SDK preloading, early room preparation and parallel ready-room checks reduce setup work. No measured latency guarantee is claimed. |
| Audio policy | The custom in-app Daily SDK view publishes microphone audio only. Browser microphone consent remains controlled by each user's browser. |
| Rescheduling/cancellation | Rescheduling preserves the internal meeting/client identity and retires the previous provider room before replacement. Cancellation blocks new app access and deletes its Daily room. |
| Background operations | A protected worker runs every minute, processing at most three eligible resources per invocation with existing leases/backoff and current-state rechecks. |
| Monitoring | Operators can inspect scheduler/HTTP outcomes and generate an aggregate read-only participant-minute estimate. |

The client-host Leave correction is scoped to client appointments. Existing direct
call hangup and internal host Leave semantics were retained. Historical test
bookings keeping Jitsi are an accepted rollout boundary, not an outstanding issue.

## 2. Architecture and access

The existing Vercel application hosts the UI and server endpoints. Supabase holds
authentication, application data and lifecycle state; Cal.com supplies booking
events; Daily hosts the audio sessions.

| Entry point | Responsibility |
|---|---|
| `POST /api/webhooks/calcom` | Verify signed booking events, persist current booking state, reconcile selected Daily rooms. |
| `POST /api/meetings/[meetingId]/conference` | Authorize the current member and issue access to the correct meeting. |
| `POST /api/guest/meetings/[bookingUid]/conference` | Validate the current booking/admission state and issue guest access. |
| `POST /api/cron/daily-lifecycle` | Run bounded cleanup/recovery using a dedicated bearer secret. |
| `/meetings/[meetingId]` | Authorized member/host meeting page. |
| `/guest/meeting/[bookingUid]` | Booking-specific guest waiting/admission flow. |

Rooms are private. Entry tokens are room-scoped, normally valid for up to 120
seconds, and issued only after authorization. Rejoining obtains fresh credentials.
Token entry expiry does not interrupt an already joined conversation every two
minutes. Guests and hosts receive audio-only publishing permissions without Daily
owner/admin powers. API keys and JWTs are not persisted in the application room
tables or exposed in app meeting URLs.

App terminal state denies fresh access immediately. Provider closure is confirmed
by exact room deletion and GET 404; failed provider operations remain retryable.
The UI distinguishes a confirmed app end from pending provider cleanup. A provider
outage can delay remote closure; it is not reported as successful deletion.

## 3. Database migration and configuration handoff

The migrations add Daily-specific state alongside the existing meetings data.
They preserve internal client/meeting IDs, booking history and the old Jitsi room
identity. Provider-room generations, leases, retry state, token-request hashes and
rate windows are held separately. The rollout boundary is captured once and is
not shifted by reapplying its SQL.

These files are **already applied**, listed in dependency order for reference:

| Migration | Purpose |
|---|---|
| [20261022000200_daily_shared_backend.sql](../../supabase/migrations/20261022000200_daily_shared_backend.sql) | Shared room identities, reservations, leases and retirement. |
| [20261022000300_daily_audio_tokens.sql](../../supabase/migrations/20261022000300_daily_audio_tokens.sql) | Guarded audio/token issuance and request limits. |
| [20261023000100_daily_lifecycle_worker.sql](../../supabase/migrations/20261023000100_daily_lifecycle_worker.sql) | Bounded cleanup discovery and locked availability checks. |
| [20261023000200_daily_booking_lifecycle.sql](../../supabase/migrations/20261023000200_daily_booking_lifecycle.sql) | Current-state booking reconciliation and trusted UID selection. |
| [20261023000300_daily_internal_rollout.sql](../../supabase/migrations/20261023000300_daily_internal_rollout.sql) | Normal internal resource discovery. |
| [20261026000100_daily_client_rollout.sql](../../supabase/migrations/20261026000100_daily_client_rollout.sql) | New-client rollout boundary and assigned-client recovery. |
| [20261027000100_daily_lifecycle_dispatch.sql](../../supabase/migrations/20261027000100_daily_lifecycle_dispatch.sql) | Protected dispatch ledger, Vault-backed dispatch and sanitized scheduler health. |

Existing booking persistence and meeting-activity migrations remain prerequisites.
The earlier single-booking POC is historical; the shared backend is the current
path. No full-schema reset, historical booking backfill or additional migration
is required to use the accepted deployment.

Permanent server environment names are `DAILY_API_KEY`, `DAILY_DOMAIN`,
`DAILY_BACKEND_ORG_ID`, `DAILY_CONFERENCE_TOKENS_ENABLED=true`, and
`DAILY_LIFECYCLE_CRON_SECRET`. Existing Supabase and Cal.com credentials remain in
their configured environments. Vault holds `daily_lifecycle_worker_url` and
`daily_lifecycle_cron_secret`; the latter matches the Vercel worker secret.
Normal usage needs no per-booking or two-account QA allowlist.

Credential values, private setup SQL, guest capabilities, provider JWTs and billing
portal session links are excluded from this report.

## 4. Verification results

The rows below are separate executions and scopes. Overlapping test counts must
not be added together or described as one completely green global suite.

| Verification | Result and scope |
|---|---|
| Full configured automated baseline | **1,155 passed / 1,156**. One existing Drive OAuth-dependent test failed. |
| Focused Phase 8 regression | **60/60 passed** across five suites, including real local SQL with simulated extension/provider transport. Overlaps baseline lifecycle tests. |
| Configured browser regression | **115 passed / 118**. Three failures concern Drive-dependent file/voice uploads and the real Drive OAuth preflight. Provider-stub navigation checks are not live media evidence. |
| Actual hosted grants | **8/8 denials passed** for anonymous and authenticated callers across protected dispatch functions/ledger. The temporary auth fixture was removed. |
| Real Cal.com production lifecycle | Create, automatic webhook delivery, same-meeting/client reschedule, UID rotation, old-room deletion, replacement generation, cancellation, guest denial and reminder cancellation passed. Both provider generations were confirmed absent. |
| Real scheduled recovery | One labeled QA room remained available during an active-state timer run. A later scheduled run retired it after End; Daily GET returned 404. No media joins, invitations, email jobs or call signals were created by this test. |
| Earlier actual SDK security check | Two synthetic Chromium contexts received remote audio tracks; no camera/screen capture was requested. Anonymous, wrong-room, tampered and expired token attempts were denied. This is separate from human audio observations. |
| Quality | Typecheck, repository ESLint with zero errors/warnings, and production build passed. The changed-file credential scan found no saved secret values. |
| Final handoff check, October 27 | Active minute schedule, three recent scheduled HTTP 200 outcomes, working login, anonymous member-page redirect and worker HTTP 401 confirmed through read-only checks. |

The host Leave defect was reproduced and corrected in `65e05d6`. Its focused
43-test run passed, and the owner subsequently confirmed both sides could rejoin.
The owner also confirmed two-way client audio, End disconnecting both users, the
final three-person call inside Robots Helper on Friday October 23, correct original
Cal.com email details, and text-to-document saving in Drive. Exact device versions
and measured group-call duration were not supplied and are not invented here.

The separate Drive-dependent automated failures are preserved. The local Google
refresh request returned `invalid_grant`; that observation does not establish the
current production credentials are invalid. The owner reported a JPG appears for
the receiver after refresh, then explicitly excluded attachment transfer from this
task. No attachment synchronization change was implemented. These findings do not
reopen the accepted Daily scope or relabel those tests as passes.

## 5. Usage and billing snapshot accepted by the owner

| Source | Observation |
|---|---|
| Daily Overview | **26 sessions; 186 participant-minutes used**. |
| Displayed included allowance | **10,000 participant-minutes**; 9,814 remaining by subtraction at capture time. |
| Overview monthly reset label | **November 1**. |
| Live sessions / active participants | **0 / 0** at capture time. |
| Displayed cloud recording / streaming usage | **0**. These features are not part of the delivered audio-call workflow. |
| Read-only session analytics | **185.717 estimated completed participant-minutes**, consistent with Overview after rounding. This estimate includes the selected interval's completed sessions and is not an invoice. |
| Billing portal | **Current estimated payment and displayed total: US$0.00**. |
| Displayed billing period / next date | **October 21–31, 2026 / October 31, 2026**. |

These are the supplied dashboard/portal observations, not a finalized future
invoice. Listing subscription product categories does not establish that video
or recording was used. The owner accepted the available usage and estimate as
sufficient; no further billing acceptance check is requested for this delivery.

## 6. Operating and recovery instructions

The active job is `robots-helper-daily-lifecycle`, scheduled every minute. It uses
Vault-backed authorization to call the existing Vercel worker. It preserves active
meetings and eligible recent overruns, retries interrupted work, and retires rooms
whose current app state no longer permits access. Each run handles at most three
resources, so a backlog or provider backoff can take additional ticks.

Use these read-only commands from the project workspace:

```powershell
node --use-system-ca scripts/check-daily-lifecycle.mjs
node --use-system-ca scripts/daily-usage-report.mjs --out output/daily-migration/usage/latest.json
```

Check the actual HTTP outcome as well as cron history: a successful cron enqueue
alone does not prove cleanup completed. `completed` is a successful worker result;
`retry_pending` needs another pass. A missing expired HTTP response is unknown,
not a presumed success. Review the Overview participant-minutes and allowance
weekly and after a large test batch; record a visible billing estimate when useful.
This routine monitoring is not another completion gate.

| Situation | Operator action |
|---|---|
| Audio cannot join | Check microphone permission, connectivity and the current booking/member access; retry through the app to obtain fresh credentials. |
| Worker HTTP 401 | Compare the Vercel and Vault cron secret configuration. Keep values out of shared logs. |
| HTTP 503, timeout or `retry_pending` | Inspect sanitized diagnostics, current row leases/backoff and provider availability; allow the next scheduled pass. Do not manually recreate retired provider identities. |
| Reschedule briefly unavailable | Replacement follows retirement and the existing cooldown. A later webhook retry or scheduled reconciliation completes it. |
| Scheduler needs pausing | Run [PAUSE_DAILY_LIFECYCLE_SCHEDULER.sql](../../supabase/ops/PAUSE_DAILY_LIFECYCLE_SCHEDULER.sql). Already queued work may finish. |
| Resume after fixing setup | Run [ACTIVATE_DAILY_LIFECYCLE_SCHEDULER.sql](../../supabase/ops/ACTIVATE_DAILY_LIFECYCLE_SCHEDULER.sql), then confirm a distinct scheduled HTTP outcome. |
| Application regression | Use Vercel's deployment rollback to a verified Daily deployment, retaining compatible environment and additive SQL. Review any provider switch separately; retained Jitsi code is not a verified operational fallback. |

The [operations runbook](../../docs/DAILY_OPERATIONS_PHASE8.md) and
[read-only SQL check](../../supabase/ops/CHECK_DAILY_LIFECYCLE_SCHEDULER.sql)
contain the detailed procedures. No booking-email schedule or five-hour mail
timing was changed by Daily cleanup activation.

## 7. Release identity and closeout

Verified original application/operations source: **`a3a71f94232343d585bc9ece3839e26cd9d5bae5`**.
Production app: [Robots Helper](https://robots-helper-two.vercel.app).
[Verified deployment](https://vercel.com/ells-projects-d87f5258/robots-helper/4XDauP8sTNoTLhsS4UWjaYq1ePSQ).
The later meeting design release is `48520099507198e86217c2f0bb849e3ea8267b0f`.
The optional-sharing/attachment release is
**`1288d3929eadca5460db20f8e003f214c3c4e56c`**, deployed and verified in Phase 5 as
recorded above. This section's older deployment link identifies the original
operations verification; the follow-up has its own deployment/evidence link above.

Phase 8 is accepted in the scope recorded on October 27. Phase 9 delivers this
report, its evidence index, a short Horace readout and operating handoff. No further
implementation was required in that original audio-only scope. The newer optional
sharing follow-up completed Phase 5 deployment and production verification. Historical results and separate
findings remain available; formal reviewer fields below are not pre-signed.

- [Evidence index](phase9/EVIDENCE_INDEX.md)
- [Short readout for Horace](phase9/HORACE_HANDOFF_SCRIPT.md)
- [Owner scope acceptance](phase8/owner-scope-acceptance.json)
- [Final read-only verification](phase9/final-read-only-verification.json)

Reviewer: ____________________  Date: ____________________
