# Daily audio permissions and participant tokens — Phase 3

October 22, 2026, Asia/Manila. Implementation and bounded local, SDK and hosted
verification pass. Both SQL migrations are owner-applied. No production deployment.

## Implemented

`lib/daily/tokens.ts` issues a server-generated, room-scoped 120-second Daily
token after current member access or guest booking/admission checks. Hosts also
receive `is_owner:false` and `canAdmin:false`; app host authorization does not
grant broad provider powers. Tokens and room configuration allow only microphone
audio publishing. Recording, automatic recording/transcription, screen sharing
and relevant paid-processing UI are disabled; no paid processing is selected by
the client adapter.

The provider response must match expected room, opaque participant ID, expiry
and policy. Daily's compressed JWT claims are checked only on its authenticated
HTTPS response, not accepted as browser authentication. This is not a replacement
for provider signature verification. No token is persisted in SQL or server logs.
The participant ID is an opaque per-meeting identifier; guest email and booking
capability are not sent as the provider user ID.

The existing member/guest POST endpoints return HTTP 200 join credentials only
when `DAILY_CONFERENCE_TOKENS_ENABLED=true` **and** the exact Phase 2 test selectors
match. Responses use `Cache-Control: private, no-store` and
`Referrer-Policy: no-referrer`. With tokens disabled, selected endpoints retain
their Phase 2 HTTP 202 preparation behavior. Request bodies cannot override room
names, owner status, permissions or expiry. No selectors or token flag were
enabled for business meetings.

Fresh checks run before and after provider work. Membership role is read again,
so a cached administrator role cannot preserve access after demotion. Guest
access requires the current booking capability, admission and the same appointment
identity. The proxy permits only the exact guest conference POST without an app
login; capability/admission checks remain inside that handler.

SQL retains hashes, issuance timestamps and leases, never JWTs. A participant
has a 15-second issuance cooldown; one room permits 30 requests per minute across
participants. A final conditional save rejects cancellation, retirement, changed
booking source and stale workers. Failed token delivery releases the lease but
retains the request budget.

Before every token mint, a fixed-policy provider update reasserts room restrictions
against dashboard drift. The app's existing live-window rules determine whether
an expiring provider join window can extend by one hour. Rescheduling conflicts
and abandoned/terminal rooms cannot use this renewal path. This does not implement
the later Daily activity heartbeat or full reschedule/cancel hooks.

## Client security adapter

`lib/daily/audio-client.ts` uses pinned `@daily-co/daily-js@0.94.0` call-object
mode with `videoSource:false`, camera-start-off and no paid audio/video processor.
It exposes join, microphone mute, participants/events, leave and destroy; camera,
screen sharing, recording and permission-admin methods are not exposed. It accepts
only fresh generated-room credentials, passing the token as an SDK argument
rather than an app URL. Unexpected local video/screen/custom tracks are stopped;
unexpected owner/publishing/admin permissions cause the adapter to leave.

Daily [documents `videoSource:false`](https://docs.daily.co/reference/daily-js/types/daily-call-options)
as unsupported by Prebuilt. This Phase 3 adapter therefore provides a tested
custom-SDK path allowed by Horace's newer module. Phase 5 still owns the visual
meeting tab. Prebuilt would need a separate passing no-camera/control test before
being chosen instead. This work does not claim that Prebuilt itself failed a
live test or switch the existing Jitsi components.

## Expiry, revocation and identity limits

- Token expiry prevents later entry/re-entry. `eject_at_token_exp:false` keeps
  an already-joined legitimate conversation from being interrupted every two
  minutes. Reconnecting requests fresh access and can renew an eligible room's
  join window. The SDK does not need periodic token replacement to remain joined.
- A previously delivered token is a bearer credential and can remain usable for
  its remaining lifetime, up to 120 seconds, after app access is removed. Fresh
  requests are denied immediately; this module does not revoke individual Daily
  JWTs. Already-joined participants need the provider ejection/end hooks in
  Phases 6–7. Do not describe current cancellation as instant token revocation.
- Booking-link possession remains the guest capability, not verified personal
  identity. Forwarded guest links/tokens are not device-bound.
- Existing app meeting activity, lifecycle, host controls and provider end/cancel
  reconciliation still need integration. Room metadata is not proof of current
  attendance. Human audio quality, physical devices, non-Chromium browsers and
  actual provider audio-only billing classification remain later acceptance gates.

See Daily's [token access/expiry documentation](https://docs.daily.co/reference/rest-api/meeting-tokens)
and [participant permissions](https://docs.daily.co/reference/daily-js/types/daily-participant-permissions).

## Hosted setup

Run these exact incremental files in the existing Supabase project's SQL Editor,
in this order:

1. [Phase 2 shared backend](../supabase/migrations/20261022000200_daily_shared_backend.sql), if not already applied.
2. [Phase 3 audio/token metadata](../supabase/migrations/20261022000300_daily_audio_tokens.sql).

Both are additive transactions, tested for reapplication locally. Do not apply
the full-schema bundle or the unrelated Module 5 file open in the IDE. Then run
`node --use-system-ca scripts/check-daily-booking-poc.mjs` and perform bounded
hosted authorization/claim checks before enabling any selected test meeting.
The owner applied both files; readiness now reports the shared table and the
audio table/read RPC available. Eleven actual hosted checks passed at 23:08,
including real authenticated RLS/denial, independent concurrent claims, the shared
issuer with actual Daily HTTP, schedule/cancellation/removal fences and exact
cleanup. No conferences joined in that hosted run; no global QA purge was used.
Earlier PGRST205 observations describe the pre-application state.

Next is the controlled actual Cal.com vendor proof in Phase 4, followed by the
meeting tab and calling/lifecycle integration. [Evidence](../output/daily-migration/phase3/RESULTS.md).
