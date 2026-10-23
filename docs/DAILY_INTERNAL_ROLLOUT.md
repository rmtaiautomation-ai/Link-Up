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

## Connection-path optimization (October 24)

Successful internal call/team/instant creation schedules room preparation with
Next `after`, so returning the calling response does not wait on Daily. The task
rechecks the host's membership and exact stored meeting, then uses the existing
durable reservation/lease workflow. It opens no media and issues no credentials.
Preparation is bounded best effort, not a new queue or scheduler; ordinary joins
still prepare on demand if it has not completed. Unanswered direct-call terminal
actions schedule authoritative unavailable-room cleanup. Existing durable retry
and scheduled-worker requirements remain for interrupted creation or failed deletion.

Joining a ready room now verifies provider identity, privacy, expiry and audio
policy with GET instead of POSTing an update for every participant. Verification
and token minting overlap; credentials are withheld until both complete, final
fresh membership/access checks pass and SQL confirms current lifecycle/generation.
Renewal or failed policy preparation still uses the fixed-policy update and lease.
There is no cross-request cache of authorization, provider policy or tokens.

The redundant middle authorization read was removed; initial and final checks
remain. Independent membership/meeting reads overlap. Page/endpoint provider
selection reuses their freshly authorized meeting rather than reading it again.
Short contention on preparation may wait up to four seconds with bounded backoff;
rate limits, ended/retired rooms and provider errors are not automatically retried.
Multiple ready-room participants no longer serialize per-participant room updates.

Incoming-call and caller-room views preload the audio module while ringing. This
downloads code only: no call object, camera, microphone or pre-answer join starts.
Browser microphone permission and deliberate retry semantics remain unchanged.
No new migration, environment flag or per-meeting configuration is required.
No production latency improvement in seconds is asserted before owner use.

## Outgoing call presentation

The direct-call button immediately opens a contact calling view while creation is
pending. Contact names are inserted as text nodes, never HTML. Successful creation
navigates with a cosmetic `outgoing=1` hint so route loading continues showing a
calling view. The page/endpoint still authorize the meeting independently; this
hint grants no access. Actual ringing/waiting-for-answer and the existing ringback
remain driven by the stored call signal. An unanswered signal lookup shows an
explicit failure rather than an endless calling screen. Creation/network failure
closes the temporary tab and reports an error in chat. Answer, team and guest
connection feedback remain unchanged, and Connected still requires provider join.

## Responsive Daily End

Daily End/host Leave immediately unmounts local audio, stops activity renewal and
shows Ending meeting. Concluded is shown only after an authoritative terminal
database update or a successful server End response. The host no longer suppresses
that terminal event while waiting for provider cleanup. Cleanup progress/errors
and an authorized Retry cleanup remain available on the concluded screen; auto-close
pauses until the End request confirms cleanup. An unconfirmed/rejected End shows
an error and Retry ending meeting, never a false concluded state.

The server commits End before reading notification recipients, then starts provider
revocation alongside notification/chat work. Fresh access checks, End CAS,
idempotent cleanup retries and no-rejoin protections remain. A provider disconnect
also triggers an immediate authoritative status read for participants; an ordinary
network disconnect on an active meeting is not reported as End. The regular polling
fallback remains four seconds without increasing idle database traffic. Legacy
provider command sequencing is retained. No SQL or configuration changes are needed.
