# Guest automatic entry — Phase A results

Date: October 13, 2026 (Asia/Manila).
Scope: establish the expected same-tab behavior and reproduce its absence before implementation.
Status: reproduction checkpoint complete; Phase B application change has not started. No push/deployment or database mutation performed.

## Baseline

Added `tests/policy/guest-auto-entry.test.tsx` with 16 cases. Router navigation, arrival and status requests are mocked QA inputs; no booking or external conference was created.

Combined command:

```text
npx vitest run tests/policy/guest-auto-entry.test.tsx tests/policy/guest-conference.test.ts tests/policy/module12-guest.test.tsx
```

Result: **6 failed / 27 passed / 0 skipped**, 33 cases across three files. The expected implementation failures remain normal failing assertions; they are not skipped or marked as expected passes. Evidence: [baseline run](guest-auto-entry-phase-a-baseline.txt).

Six confirmed gaps:
1. Initially admitted booking does not replace the current tab with its guarded room.
2. Successful Waiting → In Progress polling does not navigate without a guest click.
3. Arrival confirming concurrent admission does not navigate.
4. Repeated admitted responses produce zero navigation calls instead of exactly one.
5. The normal admitted screen still contains a new-tab Join Meeting Now link instead of a connecting transition.
6. Recovering from a transient status error to confirmed admission still requires a guest click.

Passing coverage:
- Scheduled/Waiting cannot enter before admission.
- Ended/Cancelled/Expired bookings do not poll, announce arrival or navigate into a room.
- Rejected status checks and network errors remain visible without navigation.
- End/Cancel returned instead of admission prevents entry.
- A pending admission response resolving after unmount does not navigate another page.
- Existing guarded-room tests reject unavailable bookings, withhold signing until admission, catch end racing token issuance, and return only safe waiting-page data.
- Existing guest polling/end/error behavior remains passing.

The new automatic-entry file has 10 passes and six failures; the existing guest and guarded-conference files have 17 passes combined. Typecheck PASS; ESLint for the new test file with zero warnings PASS.

## Expected Phase B behavior

- On successful confirmed In Progress (initial state, arrival or polling), navigate once using router.replace to the current booking's existing guarded room route.
- No window.open or normal extra Join Meeting Now click; display Connecting to your meeting during the transition.
- Keep server admission/token checks intact. Race protection is enforced again at the room boundary, not inferred from a previous polling result.
- Preserve cleanup and denial behavior; account for repeated updates and a later booking route so stale results cannot choose another meeting.

This checkpoint proves the missing behavior and records acceptance assertions. It does not prove same-tab browser navigation, microphone/audio, provider termination or production readiness. Phase B implements it, Phase C checks lifecycle/recovery, and Phase D verifies the browser/release/live journey.

Next: implement Phase B, then rerun the six failing assertions and affected guest/guard checks. Existing button-oriented guest tests must be updated to reflect the new navigation contract without dropping their end/denial coverage.
