# Guest automatic entry — Phase C results

Date: October 13, 2026 (Asia/Manila).
Authorization: Rommel requested the next phase after Phase B.
Status: complete locally. Not committed, pushed or deployed. Phase D production browser/build and live acceptance remain.

## Changes and behavior

- Automatic entry remains a one-time same-tab router.replace after confirmed admission. Normal entry still requires no extra guest click.
- If that navigation throws, the waiting page shows a recovery alert. If navigation has not removed the waiting page after 15 seconds, it shows a slow-connection alert. Both offer an accessible Try connecting again link to the exact guarded room.
- Recovery uses a normal same-tab browser request so a failed client router can recover and the server checks current admission again. The waiting page never issues room credentials. Polling errors suppress the retry until admission is successfully verified; ending/cancellation removes it.
- Conference end, cancellation, expiry or failed access verification removes the conference and stops polling. A later response cannot silently reopen it with the old credentials. Recovery requires deliberately returning to the booking, using a fresh same-tab browser request.
- Explicit guest leave stays on You left the meeting. Pending responses cannot force reentry. Guest leave does not end the host's conference.
- The existing room server guard rejects an ended/cancelled booking, including an end/cancel racing credential issuance. Its unavailable screen offers recovery without automatically redirecting back to the waiting page.
- Refresh of an admitted room checks current access and issues fresh restricted guest identity. Refresh after end/cancellation cannot issue access.

The five-second polling interval is unchanged. A temporary verification failure inside the conference now requires deliberate recovery rather than automatically reopening the provider. No SQL, provider configuration, host permission or business record changed.

## Validation

```text
npx vitest run tests/policy/guest-auto-entry.test.tsx tests/policy/module12-guest.test.tsx tests/policy/guest-conference.test.ts tests/policy/guest-conference-lifecycle.test.tsx tests/policy/module12-meeting-room.test.tsx tests/policy/module12-meeting-leave.test.tsx
```

Result: **60/60 PASS, six files, zero failed/skipped** — [test evidence](guest-auto-entry-phase-c-tests.txt).

- Automatic entry/recovery: 24 cases.
- Existing waiting/arrival behavior: 5 cases.
- Server conference admission/credentials/refresh: 16 cases.
- Guest conference lifecycle and unavailable page: 9 cases.
- Existing host/provider controls and meeting leave: 6 cases.
- Typecheck: [PASS](guest-auto-entry-phase-c-typecheck.txt).
- Scoped ESLint with zero warnings: PASS; command produced no diagnostics, recorded in guest-auto-entry-phase-c-lint.txt.

Tests simulate server responses, router navigation and conference provider initialization. Server guard tests invoke the real access logic with mocked database reads/signing. Refresh coverage calls the access guard again; actual browser reload behavior remains for Phase D. No live meeting was created, admitted, cancelled or ended by this phase. Real two-way audio and provider disconnect behavior are not established by these checks.

## Next checkpoint

Phase D: update the production browser journey's old Join Meeting Now assertion, verify automatic URL transition and one client tab on the production build, run release checks, then release the exact commit and record the live host/client test. The existing browser journey has not yet been updated or rerun; no complete browser PASS or deployment is claimed.
