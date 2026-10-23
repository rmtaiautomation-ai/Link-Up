# Shared Daily backend — combined plan Phase 2

October 22, 2026 (Asia/Manila). Local/provider implementation and bounded hosted
verification pass. The owner applied the Phase 2 and Phase 3 SQL; eleven combined
hosted checks passed with exact fixture cleanup. No production UI cutover.

Phase 3 now extends the preparation endpoints with opt-in participant tokens.
See [audio/token setup and limits](DAILY_AUDIO_PHASE3.md); the Phase 2 behavior
below still applies when that token flag is disabled.

## Delivered behavior

`lib/daily/api.ts` owns server-only Daily HTTP calls. `lib/daily/rooms.ts` owns
reservation, reuse, fixed-policy refresh and retirement for client, team, instant
and direct-call meetings. The selected-booking POC delegates to this same service.
Existing CRM, booking and Jitsi meeting identities stay stable.

Before an external create, SQL reserves a deterministic name and a 45-second
worker lease. One current generation is permitted per meeting. Replays reuse it;
a lost create response or failed database save can recover the same provider
room. Failures retain a safe code and 15-second retry gate. A stale worker cannot
complete a newer worker's reservation. These SQL paths were exercised in PGlite;
the later eleven-case hosted run additionally verified independent PostgreSQL
room/token claims and authenticated access in disposable fixtures.

Rooms are private, camera-start-off, screen-sharing-disabled, with microphone
publishing only (`canSend:["audio"]`) and no participant permission administration.
Provider ID, hostname, URL, expiry and policy responses are validated. Daily omits
the false initial-mute default in actual responses; that field is normalized to
false while publishing restrictions remain required.

Current-generation source metadata detects rescheduling/cancellation races.
Retirement blocks new provisioning before provider deletion; in-flight creation
must drain before deletion. A successful retirement requires a confirming GET
404. Failed deletion remains pending for a later retry. A previously published
missing room is not silently recreated under its old name. New generations
require an explicit trusted call, a one-minute cooldown and a ten-generation
limit. Public reset/delete endpoints are absent.

## Guarded endpoints

| POST route | Required access |
|---|---|
| `/api/meetings/[meetingId]/conference` | Active signed-in membership, existing organization/team/call/meeting visibility and available lifecycle state. Unanswered callees are rejected. |
| `/api/guest/meetings/[bookingUid]/conference` | Current booking capability and host-admitted `in_progress` client appointment. |

Both routes require the exact organization and meeting test selectors below.
They recheck access after provider provisioning and reject caller-supplied room
names, permissions, roles or generations. HTTP 202 returns room metadata with
`joinReady:false`, no token or API key. These are preparation endpoints, not a
working conference UI. Unauthorized users cannot write metadata or run lifecycle
RPCs; authenticated safe-column reads also require meeting access through RLS.

## Database setup on the existing project

1. Open the existing Supabase project's SQL Editor.
2. Run only [20261022000200_daily_shared_backend.sql](../supabase/migrations/20261022000200_daily_shared_backend.sql).
   It expects the existing Module 12 lifecycle/security migrations. It adds
   `daily_meeting_rooms`, RLS and service-only functions in one transaction.
3. Leave Daily test selectors empty while verifying the hosted schema. The
   application code has not been deployed by this work.
4. Run `node --use-system-ca scripts/check-daily-booking-poc.mjs` locally. Expected
   provider status is `HTTP_200`, hosted status `table_available`. Then perform
   bounded hosted authorization/claim checks using disposable fixtures before
   calling this phase fully hosted-verified.

Do not run the full `RUN-IN-SQL-EDITOR.sql` bundle, Module 5 SQL, or the old
`20261022000100_daily_booking_poc.sql` for this incremental update. The old file
remains migration history; the new backend does not depend on its table.

Resource rows restrict deletion of their referenced meeting. Retire the exact
provider resource and verify deletion before explicitly removing resource rows
and disposable meeting fixtures. A database cascade must not hide a live provider
resource. This module performs no business-data cleanup or legacy merges.

## Configuration

Keep all values server-only and secrets in `.env.local`/the separately reviewed
deployment environment. Never use a `NEXT_PUBLIC_` API key.

| Variable | Purpose |
|---|---|
| `DAILY_API_KEY`, `DAILY_DOMAIN` | Existing validated credentials and exact account hostname. |
| `DAILY_BACKEND_ORG_ID` | One organization selected for new backend endpoint tests. |
| `DAILY_BACKEND_MEETING_IDS` | Comma-separated existing test meeting UUIDs, maximum 20. Empty disables endpoints. |
| `DAILY_BOOKING_POC_ORG_ID`, `DAILY_BOOKING_POC_UID` | Optional exact controlled-booking selection for the existing signed webhook proof. Empty disables it. |

No selectors were enabled for real business meetings. Saving the key does not
switch calls to Daily. There is no automatic JaaS fallback.

## Remaining phases

Phase 3 adds scoped expiring participant tokens and verifies complete audio-only
enforcement, no camera prompts/tracks and paid-feature restrictions. The embedded
tab is Phase 5. Existing calling actions and lifecycle hooks connect to the shared
service in Phase 6; full Cal.com reschedule/cancel/link/email behavior is Phase 7.
Room expiry is currently a bounded reservation policy (scheduled end plus two
hours, at least one hour from provisioning); it is not final overrun/renewal
acceptance. Cached metadata does not prove an ongoing conference or participant
presence. Later phases must define renewal, reconciliation and cancellation
revocation before release.

See [test results](../output/daily-migration/phase2/RESULTS.md) and the
[combined implementation plan](DAILY_MIGRATION_IMPLEMENTATION_PLAN.md).
