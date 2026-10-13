# Guest correction — Phase 1 and Phase 2 results

Date: October 13, 2026 (Asia/Manila).
Authorization: Rommel requested correction Phases 1 and 2 only.
Status: reproduced entry/selection defects; Phase 2 implemented and locally validated. Not pushed or deployed. Later booking/admission/provider phases remain open.

## Phase 1 — reproduction and expected flow

The pre-fix run produced **5 failures / 13 passes** across 18 cases:

- Remembered browser email caused a lookup/redirect on page load.
- An email URL parameter automatically submitted instead of waiting for confirmation.
- The auto-submission removed the email form before the guest could edit and submit it.
- An expired Waiting booking displaced a next-week Scheduled booking.
- The generic fallback returned a lone expired Scheduled booking.

Evidence: [pre-fix reproduction](guest-phase-1-reproduction.txt). All fixtures were mocked QA data; these runs did not create or update business records.

Earlier read-only investigation separately confirmed the screenshot's October 2 guest link and October 19 Admin room belonged to different records. Admit controls remain conditional on Waiting. Actual guest provider connection and organization-ambiguous lookup remain for later checkpoints; these are not claimed as passing.

Expected flow: generic email entry requires explicit submission; direct links identify one booking; selection must reject unavailable bookings; eligible arrival marks the same booking Waiting; authorized admission then releases the guest into the host's conference. Typing an email is a lookup, not proof of email ownership. Ambiguous organization scope must require a booking-specific link rather than disclose combined private appointments; implement/test that boundary in Phase 3.

## Phase 2 — implementation

Application file: `app/guest/join/page.tsx`.

- Removed automatic lookup using `rh_guest_email` and automatic submission of the email URL parameter.
- Stopped saving/reusing guest emails in browser storage. Existing stored values are ignored, not cleared from the user's browser.
- `?email=` may prefill the editable field; the guest must click Join Meeting.
- Booking-specific UID parameters and manually pasted guest links retain their exact-booking navigation.
- Added an accessible Email address label.
- Retained explicit submit loading/error handling; rejected/failed lookups stay on the form.

No server lookup/admission/provider behavior was changed in this checkpoint.

## Validation

| Check | Result | Scope |
|---|---|---|
| Guest-entry component tests | 10/10 PASS | Saved email, URL email, explicit edited-email submission, fresh form, three UID aliases, pasted link, failed lookup and exception |
| Existing guest end component regression | 1/1 PASS | Admitted guest continues polling for end |
| Combined entry/lookup/end retest | 17 PASS / 2 FAIL | The two expired-selection failures are intentionally retained as normal failing assertions for Phase 3, not skipped or converted to expected passes |
| Production-build Chromium tests | 3/3 PASS | Saved-email form stays after three seconds; URL email remains editable; fresh form requires input. No automatic POST occurred |
| Typecheck | PASS | After correcting test-only unsupported query options |
| ESLint, zero warnings | PASS | Final changed tests included |
| Production build | PASS | Next.js 16.3.2 |

Evidence: [combined retest](guest-phase-2-retest.txt), [production browser checks](guest-phase-2-browser.txt).

The full suite is not claimed green while the two Phase 3 regressions remain. Phase 2 passes in its explicit-entry scope; this is not a completed guest-admission or live JaaS result.

An isolated production QA server on port 3101 was used only for anonymous entry-screen checks. No guest booking route was opened in these browser tests, and no live booking, invitation or file was created. Existing meetings were not deleted/reset.

## Next checkpoint

6B.3: expired and multiple-booking selection plus direct-link availability and organization scope. Keep the two reproduced failing assertions and make them pass through the actual fix. Complete dependent arrival/admission/provider work before deploying the coherent correction for the real two-person test.
