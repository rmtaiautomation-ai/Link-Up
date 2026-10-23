# Normal internal Daily calling

October 23, 2026. The owner authorized replacing per-meeting and per-pair QA
selection with normal internal Daily calling. For the organization named by
`DAILY_BACKEND_ORG_ID`, existing `DAILY_CONFERENCE_TOKENS_ENABLED=true` now selects
all `call`, `instant` and `team_meeting` records. The page, credential endpoint and
authorized End action share this choice. No new environment variable is required.

Existing membership, team/call visibility, incoming signaling, duplicate guards,
token rechecks, joined-event activity and terminal-state protections remain. Daily
failures do not silently switch to Jitsi. Client/Cal.com appointments remain under
their separate explicit selectors and later acceptance scope. Existing exact QA
IDs and the old QA pair setting are no longer required for ordinary internal
meetings; the pair fallback is relevant only when normal internal tokens are off.
Retain org, credentials and token settings as the normal configuration.

Apply `20261023000300_daily_internal_rollout.sql` after Phase 7 SQL for cleanup
discovery. It adds one service-only function returning at most three eligible
reserved internal resources in the configured org, without an arbitrary cap on
the total number of meetings. It checks latest generations, backoff, leases and
current availability; client meetings and other organizations are excluded. It
does not rewrite meeting data, start a scheduler or make provider requests.

Successful authorized End continues to delete the provider room immediately via
existing SQL. Unattended recovery/expiry requires the scheduled lifecycle POST,
its dedicated bearer secret and the new cleanup SQL. Scheduler activation remains
pending and is not implied by deploying this change. The owner can test normal
calls/meetings without assigning a new UUID in Vercel for each attempt.

The earlier two-person group and direct-call results are owner-reported acceptance
of those exact flows. Fresh group creation, team alerts, dashboard state, recovery,
device/accessibility limits and usage review remain later checks. The basic audio
interface remains as deployed; the requested visual redesign is separate work.

## Direct-call entry after Answer

Direct calls now automatically request fresh Daily credentials and connect when
the meeting reaches accepted/active state. This covers the callee arriving after
Answer and the caller observing acceptance through realtime/polling. Ringing does
not initiate audio; declined/canceled/missed/ended calls unmount the room.

There is no second Join audio meeting click on a successful direct call. Browser
microphone permission can still require consent; browser playback restrictions
retain the Enable meeting audio fallback. Connection/permission failure or later
disconnection offers deliberate Rejoin instead of automatically looping. Only the
actual provider joined event starts the activity heartbeat. No tokens are added
to navigation URLs/storage, and no new SQL or environment setting is needed.

## Team entry and connection feedback

Active team and instant meetings now enter automatically when an authorized host
or member opens Start/Join. Scheduled/waiting states do not start audio. Client
admission and guest entry remain unchanged. Answer immediately displays Answering
and prevents duplicate submissions; the temporary tab, route loading boundary and
audio entry use a consistent dark connecting screen. After ten seconds, audio entry
shows connection/microphone guidance. A stalled attempt stops after 45 seconds;
late success cannot mark that attempt connected. Failures offer a deliberate Try again; there
is no automatic retry loop. Leave stays available during connection.

SDK download and the credential request now overlap; call creation and microphone
access still wait for successful authorization. This removes one serial download
step, but real connection time also depends on the network, provider, room setup
and browser permissions. No measured production speedup is claimed. Only the
provider joined event reveals participants/microphone controls and starts activity.
The loader respects reduced motion and announces connection state accessibly.
