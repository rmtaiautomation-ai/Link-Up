# Phase 5 — Daily meeting tab

Status: **IMPLEMENTED — real app media/human verification pending**.

The existing member and admitted-guest room pages now select a Daily audio view
only when their organization and meeting ID match the existing server-side
`DAILY_BACKEND_ORG_ID` / `DAILY_BACKEND_MEETING_IDS` selectors. No selectors or
production environment values were enabled by this change. Other meetings retain
their current Jitsi implementation. Selected Daily failures never fall back to Jitsi.

The client uses the Phase 3 camera-free custom SDK adapter. Daily Prebuilt is not
used because its `videoSource:false` support did not meet the earlier no-camera
gate. Users deliberately join, receive fresh scoped credentials from the guarded
member/guest POST endpoint, and can mute/unmute, see participants, leave or deliberately
rejoin after failure. Remote tracks are attached only to audio elements. Browser
autoplay denial offers an explicit Enable meeting audio button. Tokens remain
in memory, outside URLs, storage and server-rendered page props.

Only actual SDK joined events start the existing activity hook; disconnect/error
and unmount stop it. Rejoin obtains fresh access, removes listeners, leaves and
destroys the previous instance before creating another. Guest admission and
cancel/end checks remain on page rendering and credential issuance. Host End uses
the app's existing authorized action; provider-wide ejection and network-resistant
termination remain Phase 6 work. The control is labeled End meeting to avoid
claiming provider-wide termination before that gate passes.

Validation: 72 focused UI/adapter/route/proxy cases and 39 existing guest/meeting/
leave/activity cases passed before four further Daily guest page guard cases were
added. Typecheck, scoped zero-warning lint and production build passed. The initial
lint found a render-time ref assignment, which was moved into an effect. These are
mocked UI/access tests, not new real-provider calls or human audio observations.
The final additional guest guard run is recorded in Phase 5 results.

Required to close Phase 5: use one bounded selected QA meeting locally, with token
issuance enabled only for that selection. Two authorized devices must join through
Robots Helper, hear each other, mute/unmute, see participants and leave. Verify
no camera permission prompt and no video/screen tracks, guest admission, rejected
access, manual rejoin, teardown, mobile layout and actual usage. Human audible
quality cannot be certified from the component mocks or earlier standalone SDK
trial. No JaaS live joins or production deployment are required for this check.

No production acceptance or Phase 6 lifecycle completion is claimed.

## Prepared human check, October 23

The owner and Horace confirmed availability; Horace is remote. One bounded QA
team/meeting was created with only those two existing members. A local production
build is exposed through a temporary HTTPS tunnel. Exact room selectors, token
enablement and `DAILY_CONFERENCE_PUBLIC_ORIGIN` are process-only; `.env.local` and
Vercel were not changed. The canonical origin setting requires one exact HTTPS
origin and does not trust forwarded headers or wildcard origins. Same-origin
unknown guest access returns 404, foreign origin 403, login 200. The first proxy
check failed closed (403) before that explicit origin was configured. All 49
route tests and the rebuilt production bundle pass after the origin adjustment.

The test is intended for two people for about five minutes. No successful human
audio observation is recorded yet. Exact fixture/process details remain in ignored
`test-results/daily-phase5-human/`. Once the owner reports completion, check usage,
end the exact QA meeting, retire its provider room, stop the tunnel/server and
clean only these fixtures. Its one-hour join window is not a substitute for
explicit provider cleanup. Keep human results pending until both parties confirm.

The owner subsequently deferred the human test until later in the normal app
flow. The exact QA team/meeting were removed, with no provider room found, and
the temporary tunnel/server were stopped. No human audio pass is recorded.
