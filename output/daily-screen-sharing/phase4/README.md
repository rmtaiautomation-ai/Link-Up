# Optional screen sharing — Phase 4 verification

October 27, 2026, Asia/Manila. Automated verification complete; Phase 5 release and
production confirmation remain. No push or deployment performed in this phase.

Later update: [Phase 5 deployed and verified the production meeting path](../phase5/README.md).
The results below retain their original Phase 4 scope.

## Live Daily result

[Live evidence](live-results.json) passed using the actual React room, current SDK
adapter, native Chromium `getDisplayMedia` and real Daily network transport. Member
and guest tokens came from the current server issuance code against isolated local
candidate SQL. The harness used synthetic microphones and automatically selected
only its own QA tabs; it never captured the user's desktop or other applications.

- Audio arrived before sharing; joining did not automatically capture a screen.
- Host-to-guest and guest-to-host screen video produced decoded browser frames.
- Stop sharing removed the remote view while microphone audio stayed live.
- Two concurrent screen shares rendered, then guest Leave stopped the guest's
  capture while preserving the host's share. The guest rejoined the existing share
  with fresh access after the existing token cooldown.
- Inbound audio RTP packets continued during sharing. This is technical media
  transport evidence, not a human assessment of speech quality or latency.
- The provider rejected camera activation; observed camera capture and shared
  tab/system-audio track counts remained zero. Non-owner/admin permissions stayed
  limited to microphone audio and screen video.
- Cancellation and source-ended recovery were driven through the real SDK, but
  their cancellation/ended events were deliberately simulated. The test does not
  claim manual operation of the native browser chooser or browser Stop UI.
- The local harness's authoritative End transition unmounted both room UIs and
  stopped local capture. Provider deletion was confirmed by GET 404, and the local
  post-End join endpoint denied access with 404. This did not exercise the deployed
  application or modify a production booking, membership or guest-admission record.
- Both temporary room identities were retired and confirmed absent. The successful
  run's entire media-test window was 22 seconds, capped by a 130-second hard stop.

[Receiver capture](live-guest-receiving.png) shows the actual host tab arriving at
the guest. Its recursive view is expected because the controlled test captures the
QA meeting tab itself. It is not a normal meeting-layout mockup.

## Attempts and browser scope

The first local setup attempt hit the existing one-active-meeting-per-host rule
before creating provider rooms; separate QA hosts corrected the fixture. Two later
short runs joined audio but stopped at a cancellation assertion: the fixture checked
the entire document's text, including bundled source code containing the pending
message. Scoping that assertion to the rendered root corrected the harness. Both
short attempts retired their two exact room identities; their logs/evidence remain
in ignored diagnostics. They are not relabeled as passing runs.

The default headless shell rejected tab capture; full Chromium supported native QA
tab capture with an automation flag. See [native capture probes](native-capture-attempts.json).
Those probes are separate from the subsequent successful live media run.

Phase 2's seven Chromium layout scenarios cover phone-sized viewports, receiving
when sharing is unsupported, and multiple screen views. They do not establish
physical-phone sending support, Safari/Firefox behavior, manual picker UX, or a
production human screen-sharing pass. These practical limits are documented rather
than used to claim every device/browser was tested.

## Regression and operations

The combined affected regression passed **401/401 tests across 20 files**. This
overlaps earlier phase counts; do not add them together. TypeScript, scoped ESLint
and production build passed. See [results summary](results-summary.json).

[Existing production cleanup health](scheduler-health.json) was inspected read-only:
the minute schedule remained active, recent HTTP outcomes completed successfully,
anonymous diagnostic access was denied, and the public worker returned 401 without
authorization. No dispatch, schedule, Vault or Vercel configuration was changed.

## Usage observation

[Before](usage-before.json): 28 completed sessions and **221.850 estimated completed
participant-minutes**. [After](usage-after.json): 31 completed sessions and
**224.317 estimated participant-minutes**. The account-wide interval difference is
approximately **2.467 participant-minutes** and includes the bounded QA attempts;
it is not an exclusive attribution or a finalized invoice. Analytics can lag.

No paid upgrade, recording, transcription, billing setting, invitation or production
message was activated. The previously supplied US$0.00 billing image remains a
historical estimate; it was not rechecked or represented as a new invoice. Daily's
[published pricing](https://www.daily.co/pricing/video-sdk/) includes 10,000 monthly
participant-minutes and classifies sessions that send a screen-video track at the
video rate when billable. Screen sharing is optional, not an unlimited-free-use
promise. No additional billing-approval gate is introduced here.

## Chat findings and handoff

Phase 3's automatic attachment update passed controlled component tests and a
two-window simulated-server/storage JPG check without page reload. This phase did
not rerun real Drive upload/OAuth flows. The earlier one automated failure and three
browser failures retain their recorded status. A successful client synchronization
check does not repair or verify Google OAuth credentials. Text-to-document saving
remains owner-confirmed in the earlier deployed scope.

The [main report](../../daily-migration/DAILY_FINAL_CLOSURE_REPORT.md) and
[Horace readout](../../daily-migration/phase9/HORACE_HANDOFF_SCRIPT.md) distinguish
the deployed audio migration from these locally verified follow-up changes. The
next phase is the approved release and production confirmation. Completion of the
Daily work does not constitute Horace's approval of the entire Module 12 audit.

To repeat the bounded live check explicitly:

```powershell
$env:DAILY_SCREEN_SHARE_LIVE = '1'
$env:NODE_USE_SYSTEM_CA = '1'
npx vitest run --config vitest.daily-screen-sharing.config.ts
```

The opt-in test is excluded from default unit runs. Repeat only when a new change
or unresolved concern justifies additional provider usage. Private resource details
and raw runner output remain in ignored `test-results/daily-screen-sharing/phase4/`.
