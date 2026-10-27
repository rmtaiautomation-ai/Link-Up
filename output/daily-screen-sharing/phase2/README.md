# Optional screen sharing — Phase 2

October 27, 2026, Asia/Manila. Meeting controls and shared-screen display are
implemented locally on top of the Phase 1 permissions/SDK foundation. Not deployed.

## Delivered behavior

- Joined Daily calls and meetings expose Share screen / Stop sharing alongside the
  existing microphone and Leave controls. Hosts retain the separate End control.
  Member and guest paths use the same room component.
- Sharing stays off until an explicit click. That click directly invokes the
  adapter so browser user activation is preserved. Provider events confirm the
  active state; a pending picker does not claim that sharing has started.
- Browser cancellation resets the control. Share-specific failures show sanitized,
  retryable feedback without disconnecting microphone audio. Unsupported browsers
  have a disabled share control with an explanation and can still receive screens.
- Each active screen appears in a video-only stage with its participant's name;
  own shares show a local preview. Multiple received screen tracks can render
  without a new selection UI. Participant cards become compact while sharing.
- Microphone audio elements stay mounted through layout transitions. Screen videos
  are muted, play inline and use only screen-video tracks; no camera or tab/system
  audio is added. Blocked video playback has a manual View shared screen recovery.
- Stopped/off/departed screens are removed. Track replacement updates the existing
  video element, and its cleanup clears playback without stopping a remote-owned
  track. SDK Leave/destroy cleanup remains in the Phase 1 adapter.

## Verification

- **344/344 affected tests passed** across 16 files, including Phase 1 policy,
  existing join/admission/leave behavior and the new sharing UI interactions.
- Scoped ESLint, TypeScript and production build passed.
- [Seven Chromium browser scenarios](browser-checks.json) passed: local presenter,
  remote receiver, phone, small phone, tablet, unsupported sender browser and
  multiple simultaneous screen views. Checks covered actual rendered video frames,
  no automatic share, stop/removal, Leave/End transitions, keyboard focus, toolbar
  visibility and no horizontal overflow.
- The browser scenarios mount the actual React meeting components with a simulated
  provider and synthetic canvas video tracks. They make no Daily requests, media
  device capture requests, bookings, invitations or billing changes. They are not
  evidence of live Daily screen delivery or real mobile-browser support.
- An initial browser check tested keyboard focus after a mouse action without
  entering keyboard modality. The harness was corrected to use keyboard input;
  the initial result remains in ignored diagnostics. No product focus workaround
  or disabled accessibility check was introduced.

## Preview captures

- [Desktop presenter](desktop-presenter.png)
- [Desktop receiver](desktop-receiver.png)
- [Phone receiver](phone-receiver.png)
- [Small phone presenter](small-phone-presenter.png)
- [Tablet receiver](tablet-receiver.png)
- [Unsupported browser receiving a screen](unsupported-browser-receiver.png)
- [Multiple screens](desktop-multiple-shares.png)

See [results summary](results-summary.json) for counts and source hashes. Raw local
runner output stays in ignored `test-results/daily-screen-sharing/phase2/`.

## Remaining planned phases

Phase 3 addresses attachment auto-refresh separately. Phase 4 verifies actual
multi-participant screen delivery, browser picker behavior and cleanup with Daily,
and updates the migration report. Phase 5 is the approved release. Phase 1 and 2
server/client code must ship together; existing tabs may need a refresh. No SQL
migration, environment variable, billing-setting change or production rollout was
performed in Phase 2. Historical Module 12 findings and approval status are unchanged.

Reference: [Daily screen-share start and lifecycle events](https://docs.daily.co/reference/daily-js/instance-methods/start-screen-share).
