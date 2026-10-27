# Optional screen sharing — Phase 1

October 27, 2026, Asia/Manila. Configuration and SDK foundation implemented locally.
The existing production deployment is unchanged. Phase 2 adds the controls and
shared-screen display; this phase does not claim a working end-user sharing UI.

## Implemented

- New room settings and short-lived member/guest tokens permit exactly microphone
  audio and screen video. Cameras, system/tab audio, custom media and provider
  administration remain excluded; recording and transcription stay disabled.
- The SDK keeps camera capture disabled. Joining does not initiate screen capture.
  Explicit adapter start/stop methods are ready for the Phase 2 user action.
- SDK guards accept intentionally started screen video, stop unexpected tracks,
  and continue rejecting camera/admin escalation. Browser cancel, screen-stop and
  nonfatal share errors reset the share attempt without ending microphone audio.
- Leave, destroy and remote departure stop local screen tracks. Unsupported
  browsers and old audio-only participant permissions cannot initiate sharing.
- Exact previously deployed audio-only Daily rooms can upgrade under existing
  database leases while retaining the room ID, URL and generation. Current rooms
  keep the parallel verification/token path. Unexpected broader permissions still
  fail closed; failed upgrades withhold credentials and remain retryable.
- Existing authorization, admission, terminal-state checks, rate limits and
  cleanup scheduling remain in place. No database migration or new environment
  variable is required. No existing production meeting was modified for QA.

## Provider verification

- [Token encoding](provider-token-encoding.json): one 30-second token for a
  verified nonexistent room, no token values saved. Daily returned exact `a,sv`
  publishing permissions with non-owner/admin restrictions intact.
- [Room policy](provider-room-policy.json): an isolated temporary room passed
  create/read, strict legacy rejection, explicit exact-legacy recognition,
  upgrade retaining identity, and deletion confirmed by GET 404.
- Two initial policy probes exposed Daily's normalization of default values;
  their temporary rooms were also deleted and confirmed absent. Daily omits
  `enable_screenshare=true` in room responses, so validation now normalizes that
  default while still requiring the exact explicit publishing allowlist.
- No media joins, screen captures, invitations, real bookings, paid upgrades,
  billing changes or production SQL changes were performed. This is provider
  configuration verification, not a live screen-delivery test.

## Validation and next steps

See [results summary](results-summary.json) for the final affected test counts and
quality checks. Tests cover fixed permissions, token/room policy mismatches,
concurrent legacy upgrades, cancellation during upgrade, SDK opt-in and cleanup,
plus existing calls, admission and lifecycle behavior.

The opt-in live audio harness was updated for the new permissions and shared
policy module, but was not rerun with media for this phase. Historical migration
evidence is retained as dated audio-only evidence, not relabeled.

Next: Phase 2 adds Share screen / Stop sharing and the receiver screen stage.
The server policy and browser adapter must ship together in the eventual release;
old open tabs may need a refresh to use new tokens with the matching client code.
Real multi-participant sharing and supported-browser checks remain in Phase 4.
Chat attachment synchronization remains a separate Phase 3 task. Nothing in this
phase changes the Module 12 audit approval status.

## References

- [Daily startScreenShare](https://docs.daily.co/reference/daily-js/instance-methods/start-screen-share)
- [Daily stopScreenShare](https://docs.daily.co/reference/daily-js/instance-methods/stop-screen-share)
- [Daily meeting tokens](https://docs.daily.co/reference/rest-api/meeting-tokens/create-meeting-token)
- [Daily pricing](https://www.daily.co/pricing/video-sdk/): the included allowance
  is participant-minutes. Sending screen video classifies a session at the video
  rate when usage is billable; no unlimited-free-use claim is made.
