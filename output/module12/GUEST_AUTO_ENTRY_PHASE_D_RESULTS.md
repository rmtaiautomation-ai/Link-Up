# Guest automatic entry — Phase D release results

Date: October 13, 2026 (Asia/Manila).
Authorization: Rommel requested the next phase of the plan, including its release step. Earlier GitHub push authorization remains in effect.
Status: automated release checks complete. GitHub push, Vercel production deployment and actual live audio acceptance must be reported separately; this document records the checks prepared for release.

## Browser changes and results

Updated guest-journey.spec.ts to verify automatic movement from the waiting URL to the exact guarded room, rather than expecting Join Meeting Now. Added the Admit & Join path and lifecycle checks. The Playwright configuration now supports PLAYWRIGHT_SERVER_MODE=production, using npm start and refusing to reuse an existing dev server. Development mode remains the default.

**5/5 production browser checks PASS**, zero failed/skipped — [final browser evidence](guest-auto-entry-phase-d-browser-final.txt).

- Remembered email does not silently submit or redirect.
- Email from a link remains editable and requires explicit submission.
- Empty guest email prevents submission.
- Explicit selection excludes an expired booking; Admin admits the selected appointment. The guest navigates automatically in the same tab to its matching room. Valid refresh works; explicit leave remains out beyond the polling interval; deliberate return rechecks entry. End propagates and refresh cannot rejoin. The other upcoming booking stays Scheduled.
- Admit & Join opens the host room and automatically enters the guest's existing tab into the same room. The real End Meeting for All action persists Ended and ended_at; guest end polling and refresh block reentry.

App routing, email/password sign-in, admission actions, database access and fixture creation/cleanup are real. Only the external conference provider API script is simulated, so no JaaS conference is created. These tests do not establish actual microphone/audio, provider participant synchronization or provider-wide disconnection.

Initial browser runs failed during QA setup because Node rejected the network certificate (UNABLE_TO_VERIFY_LEAF_SIGNATURE). The final run used NODE_OPTIONS=--use-system-ca and passed with TLS verification enabled. Earlier files are diagnostic evidence, not the final release result.

```text
NODE_OPTIONS=--use-system-ca
PLAYWRIGHT_SERVER_MODE=production
PLAYWRIGHT_PORT=3110
npx playwright test tests/e2e/guest-entry.spec.ts tests/e2e/guest-journey.spec.ts
```

## Other release checks

- [Focused component/server/lifecycle tests](guest-auto-entry-phase-d-tests.txt): **60/60 PASS**, six files.
- [Production build](guest-auto-entry-phase-d-build.txt): PASS.
- [Typecheck](guest-auto-entry-phase-d-typecheck.txt): PASS.
- Scoped ESLint covering changed app files, component tests, browser journey/helper and Playwright configuration: PASS with --max-warnings 0; no diagnostics.
- [Client credential scan](guest-auto-entry-phase-d-secret-audit.json): PASS, 32 assets, zero configured-secret matches. The scanner's fixed date field is historical; this file was generated during the October 13 release build.
- git diff --check: PASS.

No new SQL is required. Existing customer bookings, authentication policy and host role permissions remain unchanged. QA database rows created by the browser run were removed by the existing dedicated-test teardown.

## Delivery and live acceptance

The validated changes are prepared for GitHub main. The release response must identify the actual pushed commit and whether Vercel production is confirmed. Rebuilding an older deployment does not apply this update.

Vercel CLI credentials were unavailable in this environment. Any successful push alone is not evidence of a successful production deployment; verify the exact commit in Vercel or the currently served guest assets before live acceptance.

Once the new production deployment is Ready:

1. Use one Scheduled/Waiting QA booking and its exact Copy Guest Link in a separate private client window.
2. Click Admit Client on the Admin side. The guest should enter automatically in the same tab after the next status check, normally within about five seconds plus loading time.
3. Verify both participant names, matching room and two-way audio. Respond to microphone permission if requested.
4. Repeat Admit & Join on another eligible QA booking.
5. Refresh while admitted; leave as guest and confirm no automatic reentry.
6. End for All, verify both participants disconnect, then refresh the guest room to confirm access is denied.

Ending an early test consumes the upcoming booking into Ended. Do not reset ended records. Real audio/termination and this update's real two-person automatic transition remain pending Rommel's results. No wider Module 12 sign-off is inferred.
