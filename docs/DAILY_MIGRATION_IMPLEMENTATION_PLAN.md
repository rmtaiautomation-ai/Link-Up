# Robots Helper — combined Daily implementation plan

Prepared October 22, 2026; updated October 26, 2026 (Asia/Manila). Version 2.1.

**Current position: internal/client Daily calling is deployed; Phase 8 scheduled
recovery is activated and passed real timer/provider acceptance. Overall Phase 8
verification remains open for billing/manual evidence and unrelated Drive tests.**
Phases 1–4 retain their dated evidence. Phases 5–6 now include owner-reported
Mike/Rommel production audio, leave/rejoin and End checks, plus deployed automatic
entry, preparation/preloading, caller feedback and responsive End improvements.
The latest internal production commit is `02ba999`.

The Phase 7 original SQL is already owner-applied. The October 26 continuation
aligns normal client webhook, host and guest selection and adds assigned-client
worker discovery with a durable rollout boundary. Its new migration
`20261026000100_daily_client_rollout.sql` is owner-applied; six bounded read-only
hosted availability/anonymous denial checks passed. A fresh real Daily
API acceptance passed with local candidate SQL and signed fixture delivery.
Production commit `8d6b017` then passed actual Cal.com API/automatic webhook
create, reschedule, replacement and cancellation against hosted SQL and Daily.
Both exact provider room generations were confirmed deleted after cancellation.
Replacement recovered after the initial 35-second check, without manual repair;
this is eventual recovery rather than immediate availability. Received mail and
human host/client audio remain unverified for this client rollout.
The owner confirmed new-client Daily routing, two-way audio and both-side rejoin,
including a deployed correction separating client-host Leave from End. The original
Cal.com confirmation email's booking details were accepted from an owner screenshot.
Saved calendar/reschedule message contents and post-End link reentry were not
independently inspected in that report.

Phase 8 adds protected scheduler dispatch/HTTP diagnostics and a read-only aggregate
session-usage estimate. Vercel's permanent cron secret is owner-configured; a bounded
authorized production request returned 200 with no pending work. The new Supabase
dispatch migration and Vault setup are owner-applied, and actual distinct successful
minute requests were observed. One labelled QA resource with no media joins was
preserved while active and deleted by a later scheduled request after End (Daily
GET 404); its ended history remains. Local extension stubs are separate evidence.
The owner Overview image confirms 26 sessions and 186 of 10,000 included minutes
used, reset Nov 01, and zero displayed recording/streaming usage. It does not
establish charges or the billed audio/video category.
The full automated baseline passed 1,155 of 1,156 tests; its one unrelated real
Drive test could not refresh the existing Google credential. Retain that failure,
and do not weaken the test or claim a complete green regression. The configured
browser suite passed 115 of 118 cases; its three failures concern Drive-dependent
file/voice uploads and the real Drive OAuth preflight. Typecheck, zero-warning
repository lint and production build passed. Focused Phase 8 tests passed 60/60,
overlapping baseline lifecycle tests; do not sum counts. Detailed outcomes remain
in the Phase 8 evidence.

Final billing/manual review and full migration closure remain pending.
See [Phase 8 operations](DAILY_OPERATIONS_PHASE8.md),
[current Phase 7 details](DAILY_BOOKING_LIFECYCLE_PHASE7.md)
and [deployed internal behavior](DAILY_INTERNAL_ROLLOUT.md). Later sections retain
historical implementation instructions; this dated status takes precedence.

See [Phase 2 results](../output/daily-migration/phase2/RESULTS.md) and
[Phase 3 results](../output/daily-migration/phase3/RESULTS.md).
See [Phase 4 setup and owner decisions](DAILY_CALCOM_PHASE4.md). The owner allowed
one labeled QA booking through the existing account-wide production webhook and
later authorized one fresh follow-up to complete automatic acceptance;
that webhook remains unchanged. The Cal.com key is now saved and verified.
Both dated QA bookings are canceled; their history remains, and the temporary
provider rooms/webhooks and initial isolated QA organization have been cleaned.

## 1. Requirements and current evidence

This plan combines Horace's two supplied documents:

1. **Daily — Jitsi Meet Alternative:** evaluate Daily, prove one Cal.com booking
   creates one room, then integrate the app while retaining the old implementation.
2. **Daily audio-only integration:** integrate Daily into Robots Helper, prevent
   video/screen sharing, secure room access, verify audio-only usage and report.

The newer audio-only document controls differences. Camera/video and screen-share
testing from the earlier document is replaced by tests proving those features
cannot be activated. Screen sharing is disabled for this release, not deferred
as an enabled but untested feature. Ordinary participants cannot relax the policy.

Clients should click their Robots Helper meeting link without entering a separate
Daily code or creating a Daily account. Private Daily rooms and short-lived tokens
can be handled behind that interface. The existing host admission/access checks
remain part of the workflow; possession of a forwarded guest link is not proof
of a person's identity.

| Item | Established state |
|---|---|
| Daily account/payment setup | Owner completed; card was needed before joining worked. No further payment action is needed for credential setup. |
| `DAILY_API_KEY` | Saved locally; read-only Daily request returned HTTP 200. No secret printed. |
| `DAILY_DOMAIN` | Saved locally; exact account hostname matched the real API-created room. |
| Manual provider trial | Owner reports four people, one phone/three computers, about 30 minutes, separate simultaneous rooms, leave/rejoin, and refresh/rejoin after Wi-Fi loss. |
| Earlier Cal.com POC | Superseded by the shared private-room backend; its old migration/results are retained as history. No separate public-room creation path remains. |
| Shared backend verification | 271 tests across 11 suites pass. One bounded real Daily API acceptance passes: signed local webhook/local SQL, create/get/replay/fixed-policy update/retire, confirmed cleanup. No conference join or actual Cal.com vendor delivery in that check. |
| Audio/token verification | Phase 3 issues scoped non-owner tokens; controlled real Chromium SDK joins verify two-party remote audio tracks, no camera/screen capture requests and rejected anonymous/wrong-room/tampered/expired tokens. The production meeting tab, human audio quality and provider billing classification remain pending. |
| Hosted shared/audio schema | Both migrations available after owner application; 11 actual hosted checks pass, including authenticated RLS, service-only grants, independent concurrent claims, actual Daily token issuance, removal/cancellation/source-change fences and cleanup. No conference joins in this hosted run. |
| Production app | Internal Daily calling and UI improvements deployed. Client rollout `8d6b017` deployed after the October 26 migration; actual vendor lifecycle and cleanup passed. Client human audio/mail confirmation remains open. |

The prior trial is useful feasibility evidence. It does not certify the final
app's permission enforcement, billing classification or booking automation.

## 2. Decisions for the combined implementation

- Use the existing **Next.js backend on Vercel**, Supabase and Cal.com signed
  webhook. Daily hosts the media. No extra self-hosted media server or new n8n
  workflow is needed for the architecture currently present in this repository.
- Implement one reusable Daily backend service for client, team, instant and
  direct-call meetings. The old POC is a reference for retry handling, not the
  final room/security policy. Avoid separate competing room-creation paths.
- Keep the app's stable meeting/client IDs, booking history and existing Jitsi
  identity. Store Daily provider identity separately with one current room per
  meeting and a generation/version for safe retirement when necessary.
- Evaluate **Daily Prebuilt** for the existing meeting tab as the original module
  requests. The Phase 3 security adapter uses the custom SDK's `videoSource:false`,
  which Daily documents as unsupported in Prebuilt. It passed the bounded
  no-camera check. Phase 5 must retain this proven path, or separately prove that
  Prebuilt with the same server permissions meets the full no-camera/control
  gate before choosing it. UI convenience cannot weaken the newer module.
- Private rooms, room-scoped expiring tokens and backend authorization are part
  of the final migration. They do not require a client to type a code.
- Enforce microphone-audio publishing only. No camera, screen video/audio or
  custom video publishing. No client-side permissions broad enough to grant those
  capabilities back. Application host controls can use authorized backend calls.
- Do not enable recording, transcription, streaming, telephony, Krisp processing
  or other paid add-ons. A hidden button alone is not provider enforcement.
- Keep Jitsi code/configuration for rollback review. Its exhausted account is
  not a verified working fallback; never silently send users or tests to it.

## 3. Phase overview and status

| Phase | Deliverable | Current status |
|---|---|---|
| 1 | Existing account and local credential verification | Complete |
| 2 | Shared backend room service and reviewed data model | Complete in recorded local/provider/hosted scope; no UI cutover |
| 3 | Strict audio-only permissions, tokens and access enforcement | Complete in recorded local/SDK/hosted scope; later lifecycle/revocation and release gates remain |
| 4 | Controlled Cal.com-to-Daily room proof of concept | Complete in recorded automatic vendor/hosted/provider scope; cleanup confirmed; initial runner failure retained |
| 5 | Daily embedded in the existing Robots Helper meeting tab | Deployed for normal internal meetings; owner-reported two-person audio/rejoin/End acceptance recorded |
| 6 | Internal calls/team meetings and shared meeting lifecycle | Normal internal rollout deployed and original SQL applied; unattended scheduled recovery and broader acceptance remain |
| 7 | Full client booking lifecycle, link delivery and revocation | Normal client candidate prepared; original SQL applied; October 26 SQL verified; deployment and new vendor/mail/media acceptance pending |
| 8 | Usage monitoring, regression and human acceptance | Pending |
| 9 | Final evidence/report, reviewed rollout and production verification | Internal deployment done; final whole-migration report and closure pending |

### Phase 1 — account and credential verification: complete

Already completed: use the existing Daily account, keep the API key server-side,
save the domain and verify authentication with a read-only HTTP 200 response.
Evidence: `output/daily-calcom-poc/readiness.json`. Do not repeat account signup,
card setup or key generation as a routine prerequisite for the next phase.

This completes credential verification; it does not mean the calling UI or room
creation workflow is integrated. Deployment environment configuration belongs to
Phase 9.

### Phase 2 — shared backend and persistent room identity

Implementation tasks:

- Finish mapping `createCall`, `answerCall`, `createTeamMeeting`,
  `createInstantMeeting`, `joinMeeting`, `endMeeting`, guest admission and the
  existing Cal.com webhook into one provider service.
- Review the unapplied POC migration before any SQL application. Prepare the
  smallest additive schema for all meeting types: org/meeting identity, provider,
  room name/URL, generation, provisioning/retirement status, timestamps, safe
  failure code and recovery state. Preserve existing booking/client records.
- Restrict provider metadata writes and room lifecycle RPCs to trusted backend
  operations. Reuse the existing org/team/call visibility rules for reads.
- Implement server-only create/get/update/delete requests to
  `https://api.daily.co/v1`, with timeouts and sanitized failures.
- Persist a deterministic reservation before external room creation. Retry the
  same room name after a timeout, duplicate webhook or failed database save.
- Validate returned account hostname, room identity, URL and configuration.
  Refreshing/rejoining does not create a new room.
- Add guarded app endpoints for obtaining conference access. Planned routes:
  `POST /api/meetings/[meetingId]/conference` for signed-in users and
  `POST /api/guest/meetings/[bookingUid]/conference` for the guest workflow.
  Webhooks and existing server actions call the shared service directly.
  Both routes now exist behind exact test-meeting allowlists. They return HTTP
  202 with `joinReady:false`; participant credentials are Phase 3 work.
- Reject anonymous arbitrary room creation, foreign-org IDs, unauthorized users
  and client-supplied provider/role/permission overrides. Bound repeat requests.

Completion checks: SQL/local tests prove one room per current meeting generation,
concurrent retry convergence, safe recovery, and authorization denial. Ordinary
meetings remain on their existing provider until selected for testing.

Owner involvement: apply the exact reviewed additive SQL if hosted SQL access is
only available through the owner's SQL Editor. Do not run the full schema bundle
or the unrelated Module 5 SQL file currently open in the IDE.

Phase 2 implementation/evidence: [backend setup](DAILY_SHARED_BACKEND_PHASE2.md)
and [results](../output/daily-migration/phase2/RESULTS.md). Only
`20261022000200_daily_shared_backend.sql` is needed on the existing Module 12
database and is now owner-applied/verified. Test selectors remain disabled;
selection belongs to the controlled integration stage. Current join,
call, end, reschedule, cancellation and email UI paths are not switched by this
backend delivery; their integration stays in the phases below.

### Phase 3 — audio-only and access policy

Implementation tasks:

- Create private rooms with microphones available, cameras initially off and
  screen sharing disabled. Set these properties explicitly rather than inheriting
  permissive dashboard defaults.
- Use backend-generated tokens scoped to one room and the allowed participant.
  Check current org membership, team/call access or guest booking/admission before
  issuing each token, including reconnects and expired-token refresh.
- Permit microphone audio publishing only, using Daily's current documented
  `canSend` permissions. Room settings and token settings must agree.
- Prevent ordinary participants from promoting themselves or changing publishing
  permissions. Do not give browser host tokens unrestricted owner/admin powers
  that can bypass the audio-only or paid-feature restrictions; keep host actions
  on the backend unless narrower permissions are proven sufficient.
- Verify camera capture is never requested and no camera/screen/custom video
  track is created or published. Test attempts to override client join options.
- Keep tokens out of query strings, persistent browser storage and logs. Return
  only the short-lived join information that the client needs; never the API key.
- Recheck end/cancel/expiry after credential generation to catch races. Define
  token renewal and room expiry so legitimate audio overruns can continue under
  the existing lifecycle rules without authorizing abandoned rooms forever.

Completion checks: API/permission tests deny cross-room tokens and unauthorized
joins; controlled SDK/Prebuilt checks prove no camera prompt or video publication.
No human voice acceptance is claimed from configuration tests alone.

Phase 3 implementation and limits: [audio/token backend](DAILY_AUDIO_PHASE3.md).
The current candidate passes 327 focused cases plus the separate real SDK check.
`DAILY_CONFERENCE_TOKENS_ENABLED` and the exact meeting selectors remain off.
Tokens permit entry for 120 seconds without forcing an already-connected call
to end; active-session ejection and existing-token revocation remain lifecycle
integration work. See the documented limits before treating this as a release.

### Phase 4 — small Cal.com room-creation proof of concept

This preserves the earlier module's requirement to prove one booking before
switching all application calling flows.

Implementation tasks:

- Extend the current signed `BOOKING_CREATED` path using the shared service;
  retain organization routing, atomic client creation, company synchronization,
  team assignment, notifications and retry/duplicate protection.
- Select one controlled booking for the candidate implementation.
- Create a real Daily room with the Phase 3 policy, save its provider ID/URL against
  that exact internal meeting, and verify it in the Daily dashboard/API.
- Replay/concurrently deliver that same signed event. Confirm one CRM client,
  one appointment and one current provider room. Recover after simulated Daily
  and database failures without losing the appointment.
- Use the opt-in API harness for an early local-signed-handler/real-Daily check;
  separately record a real Cal.com vendor delivery to a non-production candidate.
  A synthetic signed fixture is not substituted for actual vendor evidence.
- Configure server-only Daily variables on that local/preview candidate and an
  isolated vendor delivery target where available. Local variables do not
  automatically reach preview deployments; do not alter the public alias to
  obtain this evidence.
- If Cal.com cannot safely deliver to an isolated candidate with the available
  setup, record the real-vendor gate as pending rather than switching the public
  deployment before the audio/security/billing gates.
- Clean up only the exact disposable provider resources and QA fixtures.

Completion check: one controlled booking reliably creates and saves one matching,
restricted Daily room; retries reuse it. A room API success is not yet a working
in-app media call or proof that emails contain the right link.

### Phase 5 — the existing custom meeting tab

Implementation tasks:

- Add the chosen Daily client package and provider-aware meeting view. Keep the
  existing `/meetings/[meetingId]` and guest conference navigation/new-tab behavior.
- Use the authorized backend join information and Daily Prebuilt initially,
  subject to the Phase 3 no-camera/no-screen gate. For a custom call object,
  request audio only (`videoSource: false`) and render remote audio without video.
- Provide display name, participant list, mute/unmute, connection/error status,
  deliberate rejoin and a clear Leave control. Preserve keyboard accessibility,
  readable controls, mobile layout and permission-denied messages.
- Keep host End Meeting for All available through the app's authorized control.
  Clean up listeners, media tracks and the Daily instance on leave/unmount.
- Connect provider join/disconnect events to `useConferenceActivity`; simply
  opening a tab must not report a successful live call.
- Show a useful reconnect/rejoin action after network loss. Manual refresh/rejoin
  is acceptable based on the owner's trial; automatic recovery is not promised.

Completion check: two authorized devices join from Robots Helper, hear each other,
mute/unmute and leave. No camera prompt, video/screen control or video track is
present. Host/client access remains different as intended.

### Phase 6 — internal calling and shared lifecycle

Implementation tasks:

- Connect instant meetings, team meetings and direct calls to the shared Daily
  service. Preserve incoming ringing, accept/decline/cancel/missed states, team
  notifications and meeting-tab navigation.
- Keep existing concurrent-start/reverse-call duplicate guards and permissions.
  A repeated Start or page refresh must not allocate another room.
- Maintain dashboard/list/card state using actual joined/disconnected events,
  current server activity and terminal meeting state. Record provider-presence
  uncertainty honestly; app state is not independent provider attestation.
- Make End Meeting for All stop provider participation as well as the app state.
  Block fresh tokens/reentry immediately, then retry failed provider termination
  durably. Do not display provider closure as confirmed when its API call failed.
- Preserve the distinction between member leave, host end and direct-call end.
  Reconcile active calls, abandoned rooms and expiry without bulk-ending history.
- Retain the current 30-second joined activity renewal/120-second lease and
  45-second ringing rules unless a demonstrated integration issue requires a
  documented change. Test overrun and prolonged suspension behavior explicitly.

Completion check: instant, team and real caller/callee UI flows pass; team alerts
and dashboard state agree with the tested lifecycle; provider end and old-token
reentry tests pass. An arranged answered fixture does not certify real ringing.

### Phase 7 — full Cal.com appointment lifecycle and link delivery

Implementation tasks:

- Complete host/client joining through the existing guest waiting/admission flow.
  Email links continue to open Robots Helper; the backend resolves the current
  Daily room and supplies an appropriate token. No extra Daily login/code.
- Verify Cal.com's actual confirmation/reschedule/cancellation messages separately
  from Robots Helper's own email worker. Inspect current event-location settings
  and actual received mail before claiming which service sends which link.
- Preserve Robots Helper's existing **five-hour reminder delay**, activation
  cutoffs and cancellation/version checks. Do not change delivery timing to
  three hours as part of this migration.
- Reschedule the same appointment without duplicating its client/internal meeting.
  Update availability and the current link. Retire/replace the Daily room generation
  when necessary to invalidate already issued access for the old schedule;
  duplicate/stale reschedule events must not allocate further rooms.
- Cancel appointments by denying new app tokens and retiring the actual Daily room
  so copied provider URLs/tokens cannot bypass app cancellation. Reconcile failed
  provider deletion; a failed deletion remains pending, not a successful revocation.
- Keep the internal meeting/client identity and canceled booking history. Do not
  reuse a retired provider room name for a different appointment.
- Test two simultaneous client appointments with separate rooms. Client A's room
  or token must not grant access to Client B's room. Match current-UID link behavior
  to the existing booking alias/history rules.
- Test expiry against the app's lifecycle and legitimate overruns, including
  participants still connected, fresh joins and reconnect after the window ends.

Completion check: actual create → correct recipient/link → host/client join →
reschedule → cancellation/expiry flows pass without duplicate data, stale access
or changes to reminder timing. Old Jitsi IDs are not overwritten to hold Daily URLs.

### Phase 8 — usage monitoring, regression and manual acceptance

Usage tasks:

- Record Daily dashboard usage/billing before and after controlled media tests.
  Keep live provider/media runs opt-in; default automated tests use mocks/local SQL.
- Plan a bounded media test batch before running it, count all host/guest/browser
  participants and reuse those sessions where it does not invalidate the test.
  Record actual minutes; no broad unbounded browser-context sweeps.
- Implement the simplest required periodic usage process: authorized owner/admin
  reviews the current Daily billing cycle weekly and before/after each live QA
  batch, recording used/free remaining minutes and unexpected product categories.
  Use documented provider metrics only if automating; distinguish estimates from
  Daily's billing totals and note any reporting delay.
- Flag unexpected growth and increasing allowance consumption for owner review.
  Do not assume provider calls stop at 10,000 minutes or auto-terminate legitimate
  calls based on an estimated counter. Do not activate paid add-ons.

Planning assumption from Horace: 22 weekdays, three-person 30-minute team meeting
and one two-person 30-minute client appointment per weekday:

| Activity | Estimated participant-minutes/month |
|---|---:|
| Team meetings: 3 × 30 × 22 | 1,980 |
| Client appointments: 2 × 30 × 22 | 1,320 |
| Combined baseline | 3,300 |

That leaves 6,700 of the advertised 10,000 allowance under these assumptions;
it is not a verified remaining balance. QA, instant/direct calls, longer meetings,
extra attendees and reconnect overlaps can increase actual usage.

Regression and human tasks:

- Run focused unit/SQL/authorization tests, the complete existing configured
  automated/browser regressions, and the required typecheck, zero-warning lint
  and production build. Keep provider-stub results separate from bounded actual
  provider runs and preserve initial failures.
- **Manual A:** two-person in-app audio, mute/unmute, leave, no camera request,
  and no published video/screen tracks.
- **Manual B:** three-person 30-minute team call, supported phone/computer/browser
  combinations, clear audio, ringing/invites, leave/rejoin and Wi-Fi-loss recovery.
- **Manual C:** actual client appointment from booking through host/client joining,
  separate simultaneous appointments, rescheduling and cancellation revocation.
- **Manual D:** actual Daily usage, audio-only classification, no unexpected paid
  products and no add-on activation. Verify on the provider dashboard, not from
  hidden controls or cameras-off UI alone.
- Include anonymous/cross-org/removed-member and wrong-room-token denial, replay,
  expiry/overrun, provider outages, host end failure/retry and resource cleanup.
- A 45-minute client call from the older document is optional when the test budget
  permits; the newer required 30-minute team call still needs final in-app evidence.
- Record exact devices/OS/browser versions and manual outcomes. The agent cannot
  certify human audio quality from synthetic media; Rommel/Horace supply that check.

Completion check: all required automatic/manual checks pass with real evidence,
actual usage recorded and no unresolved core audio/security/billing gate.

### Phase 9 — report and controlled release

Before production:

- Produce one Daily migration report listing the backend endpoints, chosen UI,
  environment names without values, schema/provider identity, access/token policy,
  strict audio restrictions, exact automated/manual outcomes, participant-minutes,
  billing observations, cleanup and remaining limitations.
- Record API-only, mocked, local, preview and real-vendor evidence separately.
  Reconcile the earlier 183-test POC report as historical rather than counting it
  as a new full-system pass.
- Prepare the scoped release, additive SQL order, Vercel server-only credential
  setup, provider-selection cutoff and rollback procedure. Preserve existing
  active/legacy meetings instead of changing every row's provider globally.
- Obtain release authorization for the concrete reviewed candidate. Horace's
  document states: **"Do not deploy to production until audio-only behavior,
  participant permissions, meeting access, and billing behavior have been verified."**

After that gate and deployment authorization:

- Apply only reviewed additive schema and configure the deployment's server-only
  Daily variables. Deploy the verified candidate; `.env.local` does not do this.
- Start with a controlled meeting/booking. Verify actual public joins, audio-only
  behavior, calendar/email links, app status, cancellation and usage; clean up QA.
- Expand provider selection only after the smoke check passes. Retain the old
  implementation for rollback review; its JaaS quota blocker prevents assuming
  immediate service restoration by switching back.
- Append deployment SHA/identity, production results and actual usage to the new
  report. Preserve Module 12's dated JaaS evidence; update current acceptance only
  with new evidence and retain unrelated open findings. Leave approval/signature
  fields blank until the actual authorized reviewer signs.

Completion check: approved release works in production, evidence and owner review
are recorded, and the required acceptance gates are satisfied. Report preparation
or a passing build alone does not mark the migration production-ready.

## 4. Source-to-phase mapping

| Requirement source | Covered in this combined plan |
|---|---|
| Earlier account setup and free-plan check | Phase 1; account/card exception recorded; Phase 8 actual usage |
| Earlier manual provider trial | Existing evidence; final in-app retest in Phase 8 |
| Earlier room separation and privacy | Phases 2–3, 7–8 |
| Earlier small Cal.com booking POC before full migration | Phase 4, using Phases 2–3 backend/policy |
| Earlier Prebuilt embedding and guest experience | Phases 3, 5, 7 |
| Earlier cancellation/expiry/rescheduling/link delivery | Phase 7 |
| Earlier internal meetings and keeping Jitsi available | Phases 6, 9; JaaS capacity qualification retained |
| Earlier suitability, limitations and development estimate report | Phase 9; estimates refined after Phase 3 technical gate |
| New audio module Phase 1: account/API key | Phase 1 complete |
| New audio module Phase 2: backend room API | Phases 2, 4, 6–7 |
| New audio module Phase 3: audio-only | Phase 3, verified again in Phases 5/8 |
| New audio module Phase 4: frontend | Phase 5 |
| New audio module Phase 5: security/access/expiry | Phases 2–3, 6–8 |
| New audio module Phase 6: manual tests A–D | Phase 8, with earlier controlled checks |
| New audio module Phase 7: usage monitoring | Phase 8; initial budget starts before provider media tests |
| New audio module Phase 8: report/release restriction | Phase 9 |

## 5. How to continue without replanning after every phase

Next action is **Phase 2**, using Phase 3's security/audio rules when designing the
backend. When implementation is authorized, follow this file in order and update
each phase's status/evidence rather than asking the owner to restate the next task.
Routine coding, fixes, documentation and scoped checks can continue under that
implementation scope. Ask only for missing access, an actual unresolved product
decision, required human media testing, new paid activation or deployment
authorization. A failed check is fixed or recorded; it is not silently skipped.

The owner is needed for human audio observations, SQL Editor actions if no trusted
SQL access exists, preview/vendor configuration if inaccessible, and final review.
Credential setup is complete and does not need repeating unless verification fails
or the owner rotates the key. This planning request does not itself authorize the
remaining application changes or a production rollout.

## 6. Code map and documentation

| Area | Current files / planned responsibility |
|---|---|
| Cal.com handler | `app/api/webhooks/calcom/route.ts`: signed create/reschedule/cancel |
| Atomic booking/company persistence | Existing `20261019*` and `20261020000100` SQL migrations |
| Prior POC | `lib/daily/booking-poc.ts`, `20261022000100_daily_booking_poc.sql`; review/adapt, not final policy |
| Meeting actions and permissions | `lib/meetings/actions.ts`, `access.ts`, `queries.ts` |
| Member meeting tab | `app/(app)/meetings/[meetingId]/page.tsx`, `MeetingPageClient.tsx` |
| Conference UI | `components/meetings/MeetingRoom.tsx`; add Daily adapter/view |
| Guest access | `lib/meetings/guest-conference.ts`, `guest.ts`, `app/guest/meeting/[bookingUid]/` |
| Activity and lifecycle | `components/meetings/useConferenceActivity.ts`, `lib/meetings/lifecycle.ts` |
| Client email entry point | `lib/booking-email/template.ts` sends the existing Robots Helper guest link |
| Safe credential readiness | `scripts/check-daily-booking-poc.mjs` |
| Prior scoped test/evidence | `tests/policy/daily-booking-poc.test.ts`, `output/daily-calcom-poc/` |

Official references checked October 22, 2026:

- [Room API](https://docs.daily.co/reference/rest-api/rooms/create-room)
- [Room availability/expiration](https://docs.daily.co/reference/rest-api/rooms)
- [Meeting tokens](https://docs.daily.co/reference/rest-api/meeting-tokens/create-meeting-token)
- [Permissions guide](https://docs.daily.co/docs/daily-js/guides/permissions)
- [Participant permissions](https://docs.daily.co/reference/daily-js/types/daily-participant-permissions)
- [Prebuilt customization](https://docs.daily.co/docs/prebuilt/customizing-daily-prebuilt)
- [Pricing and usage](https://www.daily.co/pricing/video-sdk/)

Daily documents audio-only publishing restrictions in its permissions guide and
notes that participant administration can change permissions. This is why host
permission design is an explicit gate. Pricing states that sending any camera or
screen-share video track changes that session's billing classification, and that
Daily Video has no automatic hard spending cap after its included allowance.

## 7. Review and testing checkpoint for every phase

Each phase follows: implement → review the changed behavior and diff → run the
appropriate checks → fix findings → rerun affected checks → record the outcome.
Code written, a room created or an API HTTP 200 alone does not establish that the
whole phase works. Model recommendations guide the coding/review work; the model
choice is not acceptance evidence.

| Phase | Verification required before recording PASS |
|---|---|
| 1 — credentials | Saved server-only key/domain and successful read-only authentication. Already recorded. |
| 2 — backend | Actual candidate SQL and focused tests for durable reservation, concurrent delivery, refresh reuse, lost-response/save recovery, denied unauthorized creation and organization isolation. Record local vs hosted scope. |
| 3 — audio/security | Room/token permission checks, attempted video/screen activation, no camera request or published video, wrong-room/expired-token denial, and no participant permission escalation. API key/tokens absent from public artifacts/logs. |
| 4 — booking POC | Real Daily room matched to the correct saved appointment, repeated/concurrent webhook produces no duplicates, failure recovery and exact fixture cleanup. Record actual Cal.com delivery separately from locally signed fixtures. |
| 5 — meeting tab | Browser coverage of join/leave, names, microphone permission denial, mute controls, connection errors, cleanup and mobile layout; real two-way audio observation on two devices and no camera request. |
| 6 — internal calls | Actual incoming ring/answer/decline/missed behavior, team notifications, concurrent-start guards, joined-state updates, member leave, host end, provider termination failure/retry, overrun and abandoned-room expiry. |
| 7 — appointments | Create, received current links, guest admission/join, same-client reschedule, stale replay denial, cancel/expiry including copied URL/token reentry, two simultaneous client rooms and preserved reminder timing/history. |
| 8 — regression/usage | Complete configured regression and quality commands, required human tests A–D, actual provider usage/categories, no unexpected paid features, recorded browser/device scope and cleaned QA fixtures. |
| 9 — release | Report/release review, required preproduction gates, authorized deployment identity, bounded actual production smoke and final usage/cleanup evidence. |

### Model use and review priority

Use GPT-6.1 Sol High as the normal implementation setting when available, with
Medium suitable for the scoped Phase 5 UI work. Prefer Astra High for the
security/permissions work in Phase 3, cross-system lifecycle work in Phases 6–7,
and final release review in Phase 9. Phase 1 is complete. Phase 4 and Phase 8
normally use Sol High. A separate review pass should concentrate on token scope,
role escalation, duplicate creation, end/cancellation races, billing-related
media settings and unrelated regressions. This is not a requirement to run
parallel agents or switch models for every small edit.

### Evidence recorded after each phase

Use this compact record in the phase results:

- Phase number and candidate source identity (commit or explicitly recorded
  working-tree changes).
- Changes made and requirements satisfied.
- Review findings and their resolution.
- Checks run, exact passed/failed/skipped totals and evidence paths.
- Whether each result is mocked, local SQL, hosted, real provider or human observed.
- Live testing's actual participant-minutes and cleanup outcome, when applicable.
- Open issues, limitations and the next phase from this plan.
- Status: `NOT STARTED`, `IN PROGRESS`, `IMPLEMENTED — VERIFICATION PENDING`,
  `PASS IN RECORDED SCOPE` or `FAILED — FIX REQUIRED`.

A phase awaiting required human audio or provider billing evidence stays
`IMPLEMENTED — VERIFICATION PENDING`; unrelated preparation can continue. Preserve
failed attempts and report the corrected retest rather than rewriting the failure
as a skip. Report only a tested browser/device scope, not universal compatibility.

Run focused checks after each relevant change. Run the complete regression and
release-quality checks at Phase 8 and again only if subsequent changes require
them. No need to repeat every long suite after an unchanged documentation edit.

All paid-provider/media checks remain explicit, bounded runs. Reuse controlled
participants, avoid fresh-context call sweeps, check actual usage, and do not
activate paid add-ons or deploy to production to obtain an earlier-phase PASS.
No set of tests guarantees the absence of every possible future defect; PASS
means the stated requirements passed the recorded checks on that candidate.
