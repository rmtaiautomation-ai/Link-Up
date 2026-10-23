# Phase 4 — one actual Cal.com booking to the Daily candidate

Status: **PASS IN RECORDED SCOPE — October 23, 2026 follow-up**. Phases 2–3 retain
their separately recorded bounded results. The production application still uses
its current conference path. This phase does not certify the final guest/call UI,
rescheduling, active participant ejection, reminder delivery or production release.

## Owner decisions, October 22, 2026

The existing Cal.com webhook applies to **all event types**. The owner selected
using that same account and explicitly allowed **one labeled QA booking in the
live app**. Keep that original webhook untouched. Its normal delivery will create
the corresponding live QA appointment/notifications; cancellation must reach it
too. Preserve the canceled QA history unless exact deletion is separately agreed.
The isolated candidate writes to its own fresh disposable QA organization.

The owner then supplied `CALCOM_API_KEY` locally. Read-only API v2 `/me` returned
HTTP 200 for the intended owner account. No credential value was printed.

## Completed automatic follow-up — October 23, 2026

The owner authorized continuing Phase 4 after the remaining automatic acceptance
gate was explained. One new labeled QA booking was made on the unchanged
Contractor event. The test receiver used the same configured organization and an
exact fresh QA email/first signed UID selector. This avoids inserting the same
globally unique booking UID into a second organization. The existing production
webhook stayed active, so the candidate and deployed handler shared the original
atomic create/duplicate arbitration. No synthetic event or manual replay was used
to obtain the successful automatic creation result.

At **21:06:28 Asia/Manila**, Cal.com's external signed `BOOKING_CREATED` delivery
returned **200 with Daily ready**. Hosted checks and a real provider GET confirmed
one linked client, one meeting and one private audio-only room. Company, appointment
times and timezone matched the actual vendor booking. Three concurrent local
replays then returned 200 while preserving those records, the original Jitsi room
identity and the four creation notifications. These replays are labeled separately.

At **21:07:41**, actual external signed `BOOKING_CANCELLED` returned 200. The app
and Cal.com both recorded cancellation. The four legitimate cancellation
notifications are separate from the four original creation notifications.

The resident runner's final assertion initially compared all `client_booking`
notifications with its creation-time count, so it failed **1 case** when cancellation
correctly increased that count from four to eight. The failed execution is retained;
it is not relabeled a passing runner. The harness now compares only notifications
titled `New client booking`. A subsequent **5-case read-only acceptance audit passed
5/5, zero failed/skipped**, verifying the captured automatic signed creation,
concurrent replay evidence, current hosted identity/data, actual cancellation and
correct notification counts, real provider absence and external cleanup. It made
no additional booking, room or join. The corrected full resident session was not
rerun because that would require another appointment; no such retest is claimed.

Cleanup is confirmed: Daily GET is 404, exact provider metadata is absent, the
canceled QA history remains, and the reminder job is skipped with zero send attempts.
The temporary webhook was deleted and tunnel stopped. The receiver is closed.
Fresh Cal.com reads confirm the original account/event webhook lists and event
settings match their baselines. This phase used **zero media joins/participant
minutes**, no paid add-ons, no new SQL migration and no production deployment.

Current evidence is in [Phase 4 results](../output/daily-migration/phase4/RESULTS.md),
`vendor-eb167373-results.json`, `final-eb167373-audit.json` and
`source-eb167373.json`. Shared results contain counts/hashes; raw signed vendor
bytes, credentials and detailed runner output remain in the ignored session directory.

**Next: Phase 5 — integrate Daily into the app's meeting tab.** Full guest media,
internal calling, rescheduling/revocation, reminder delivery, human audio and final
production acceptance remain later-phase gates. This backend proof does not close
the historical Module 12 report or switch any production user to Daily.

## Actual run and cleanup — October 22–23, 2026 (Asia/Manila)

The existing Contractor event was used without editing its settings. One separate
event-scoped QA webhook was added; the original account-wide webhook stayed active.
Cloudflare tunnel attempts failed certificate verification, including attempts
using existing trusted roots and Cloudflare's bundled public roots. TLS checking
remained enabled. A temporary LocalTunnel receiver passed external HTTP boundary
checks, although some requests returned 408. No production deployment occurred.

Cal.com's API accepted **one** labeled QA booking. The normal public webhook saved
it in the live organization. Automatic delivery also reached the isolated candidate,
but returned **409**: `meetings.booking_uid` is globally unique in this shared hosted
project, so an identical UID cannot be independently inserted into another QA org.
The failed attempt is preserved in `initial-isolated-org-conflict.json`. This was
a fixture-isolation mismatch; the uniqueness constraint was not weakened.

The candidate was then bound only to that exact owner-authorized live QA booking,
with vendor metadata, attendee, title, organization and original IDs checked. One
**local replay of the captured actual vendor-signed bytes** successfully provisioned
a new real private Daily audio-only room. Three concurrent local replays returned
200 and retained one client, one meeting and one room. Client/meeting/Jitsi identity,
company and timezone were preserved. These replays are **not** successful automatic
Cal.com create deliveries. No automatic successful create retry was recorded.

Actual Cal.com cancellation returned 200, and its external signed cancellation
reached the candidate with 200. The app's QA appointment was confirmed canceled.
Cleanup completed at **00:47 on October 23, 2026 Asia/Manila**: the exact Daily room
was deleted and GET returned 404; its provider metadata was removed; the isolated
QA organization is absent. The canceled live QA client/appointment history remains.
Its reminder job is skipped, with zero provider attempts. The exact temporary
webhook was deleted; the original account webhook matches its private baseline.
The receiver is no longer listening. No further booking or media join was made.

Evidence: `output/daily-migration/phase4/initial-isolated-org-conflict.json`,
`local-recovery-results.json`, `vendor-results.json`, `cleanup-results.json`.
The initial resident runner reported a test pass on its explicit `stop` branch;
that is **not acceptance**. Its evidence says incomplete. The branch now fails
explicitly when stopped before acceptance. The separate real recovery test passed
one case. The final interrupted resident session has no completed runner result;
its recorded local replays/cancellation remain individual observations.

At the end of that initial run, the remaining Phase 4 gate was a successful automatic signed `BOOKING_CREATED` delivery
to the candidate that provisions/reuses the real room, with exact cleanup. Use
the same live QA org for a separately authorized new labeled booking, or a fully
independent staging database. Do not reuse the cleaned session or create another
live booking without authorization; the owner allowed only one in that initial run.
The separately authorized follow-up above completed the automatic gate.
Phases 5–9 and the production release gate remain pending.

## Prepared receiver

- `tests/support/daily-vendor-gate.ts`: test-only HMAC ingress, exact event slug
  and owner-controlled attendee email, synchronous durable first-UID selection,
  pinned replay/cancellation scope and bounded payload/delivery volume.
- `tests/live/daily-calcom-vendor.acceptance.ts`: opt-in loopback-only HTTP receiver
  invokes the **actual candidate POST handler**, real hosted Supabase transactions
  and the real Daily API. This is not a deployed Next.js full-stack execution.
- Only signed PING and one selected booking's create/cancel can reach that handler.
  No UI, environment-file routes, admin endpoints or media joins are exposed.
- Fresh QA signing secret/organization are process-local. No application rollout
  selector or production credential is changed in `.env.local` or Vercel.
- Captured raw vendor create/signature, exact fixture identifiers, private commands
  and the signing secret stay in ignored `test-results/daily-calcom-vendor/`.
  Shared evidence contains status, counts and hashes rather than raw credentials.
- QA members are not created, so the isolated organization has no real notification
  recipients. Its email worker is off; the production worker's existing org scope
  must remain unchanged. Vendor confirmations and the live QA copy follow the
  existing account's normal behavior.

The prepared session is now closed and contains dated vendor evidence. Startup refuses to
adopt an existing organization. A failed/stopped session requires inspecting its
private manifest and exact cleanup before creating a replacement session.

## Receiver procedure (a future newly authorized session)

1. Verify the key using an authenticated **read-only** API v2 profile request.
   Inspect existing event/webhook scope without changing the original subscription.
2. Create or identify the one clearly labeled `daily-phase4-qa` event type in the
   authorized account. Use only the owner-controlled QA attendee address recorded
   privately. Verify its availability and ordinary booking requirements.
3. Start the explicit receiver on `127.0.0.1:4318`:
   `DAILY_VENDOR_ACCEPTANCE=1`, `NODE_USE_SYSTEM_CA=1`, then
   `node node_modules/vitest/vitest.mjs run --config vitest.daily-vendor.config.ts`.
   The private `ready.json` confirms startup. Do not run the media acceptance suite.
4. Create a temporary Cloudflare Quick Tunnel to **only this receiver**, using the
   official downloaded `cloudflared` binary. No service installation, DNS change,
   paid plan or account access policy change is needed. Verify external unsigned
   rejection and no access to other routes before registering the subscriber URL.
5. Add a separate event-scoped Cal.com webhook with `BOOKING_CREATED` and
   `BOOKING_CANCELLED`, default unmodified payload and the private QA secret.
   Keep the production webhook active and unchanged. Store the exact new webhook
   ID, event ID and temporary URL in the ignored manifest for cleanup.
6. Make **one** actual Cal.com booking, visibly labeled Daily Phase 4 QA. Record
   its automatic external signed delivery, successful handler response, one linked
   client/meeting/private provider room and exact provider identity/policy.
7. Issue private receiver commands through `command.json` (`verify`, `replay`).
   Three concurrent local replays must preserve the original identity/counts.
   Label these as local replays of captured vendor bytes, not new vendor retries.
8. Cancel that exact appointment through Cal.com. Verify the external cancellation
   reaches both candidate and existing live app, with no pending reminder send.
   Full Daily cancellation/revocation behavior remains Phase 7; do not infer it
   from manual QA resource retirement in this phase.
9. Issue `finish` only after successful vendor create/cancel and replay checks.
   The receiver retires its exact Daily resource (DELETE + GET 404 through the
   shared service), then removes only its fresh QA org's fixtures. PASS is written
   only after cleanup confirmation. A private `stop` records incomplete acceptance.
10. Remove the exact temporary webhook, disable/remove the exact disposable event
    as appropriate, stop the quick tunnel and verify the original webhook remains
    unchanged. No bulk deletion, provider upgrade or public alias deployment.

The receiver expires after one hour. Timeout cleans candidate fixtures but cannot
cancel a vendor appointment by itself; always verify Cal.com cancellation and
temporary webhook/tunnel cleanup independently. Do not let this session run as a
production integration.

## Recorded preparation checks

- 12 local gate tests passed; no external provider/database calls.
- One opt-in receiver smoke test passed: actual candidate signed PING returns 200,
  unsigned POST returns 401, unrelated file path returns 404. No hosted writes or
  Daily/Cal.com calls in smoke mode.
- Official Cloudflare Windows binary downloaded to the OS temporary directory;
  version 2026.10.3. No public tunnel started and no service installed.
- The initial partial run and completed automatic follow-up are recorded above;
  their failed executions remain visible alongside the subsequent audit pass.

References checked October 22, 2026:

- [Cal.com webhook documentation](https://github.com/calcom/help/blob/main/webhooks.mdx)
- [Cal.com API v2](https://cal.com/docs/api-reference/v2/introduction)
- [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
- [Official cloudflared downloads](https://developers.cloudflare.com/tunnel/downloads/)
