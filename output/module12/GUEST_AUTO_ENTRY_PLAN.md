# Guest admission — automatic entry in the same tab

Date: October 13, 2026 (Asia/Manila).
Status: Phases A, B and C complete; Phase D automated checks and release complete. Application commit 3306b35 was pushed to GitHub main, successfully deployed to Vercel Production and verified in the public production guest-page assets. 60/60 focused checks, 5/5 production browser checks, typecheck, zero-warning lint and build pass. Real host/client automatic transition, audio and provider disconnection acceptance remain pending Rommel's live test. No existing customer booking was changed. Browser tests used isolated QA records that were cleaned up. See [Phase A results](GUEST_AUTO_ENTRY_PHASE_A_RESULTS.md), [Phase B results](GUEST_AUTO_ENTRY_PHASE_B_RESULTS.md), [Phase C results](GUEST_AUTO_ENTRY_PHASE_C_RESULTS.md) and [Phase D results](GUEST_AUTO_ENTRY_PHASE_D_RESULTS.md).

## Intended experience

The client opens their booking link and stays in its waiting room. When an authorized host clicks Admit Client or Admit & Join, the client automatically moves into that booking's conference in the same browser tab. There is no second Join Meeting Now click and no new client tab.

Rommel reported successfully seeing host and client in the same conference after the previous correction. That confirms the reported matching-room case; microphone audio, end/disconnect behavior and wider Module 12 acceptance remain separate checks.

## Implementation approach

Use the existing guarded `/guest/meeting/[bookingUid]/room` route. In GuestMeetingClient, use Next.js router.replace when a successful server result confirms In Progress, or when an initially loaded booking is already In Progress. The room route rechecks admission before issuing participant credentials. Replace navigation means browser Back will not return to a waiting page that immediately redirects again.

The address changes to the room route in the same tab. Show a brief Connecting to your meeting message while navigation completes. Remove the normal admitted-screen join button and text saying a new tab is required. A manual same-tab retry/link may appear only when an actual navigation/connection failure requires recovery.

Reuse the current five-second polling interval. Admission should trigger navigation on the next successful check, normally within about five seconds plus request/load time. Do not claim an instantaneous transition. Anonymous guest realtime access is not needed for this correction.

Browser microphone permission or provider-specific prompts may still require the client to respond. The application cannot bypass browser permissions; automatic page entry alone does not establish two-way audio.

## Phase A — establish expected behavior and regression cases

- Read the relevant installed Next.js routing/effect guidance before modifying application code.
- Add regression cases for Waiting → confirmed In Progress automatically navigating once to the exact room route.
- Cover initially In Progress, repeated poll responses, failed lookup, Scheduled/Waiting, Ended/Cancelled/Expired and admission immediately followed by end.
- Confirm there is no window.open or new-tab guest flow.

Gate: expected navigation and denial/error cases are recorded; the automatic-entry assertions fail against the current button-only behavior.

## Phase B — implement the same-tab transition

- Add router.replace in an effect driven by confirmed guest state and absence of an unresolved error. Use a per-booking navigation guard so repeated results do not issue duplicate navigation requests.
- The successful server arrival response can also confirm In Progress if admission happened concurrently. Use the same transition path rather than a second navigation implementation.
- Display a connecting state, remove the normal Join Meeting Now button, and keep available appointment information readable during transition.
- Clean up pending polling/arrival work when the waiting component unmounts. Stale responses must not navigate to a different booking.
- Keep the existing conference server guard, room naming, provider configuration and nonmoderator credentials.

Gate: the correct client tab navigates automatically only after confirmed admission; no extra conference tab opens and all focused component cases pass.

## Phase C — verify failure, refresh, leave and end behavior

- If the host ends/cancels while navigation is occurring, the room server guard denies entry and shows the unavailable result; no redirect loop back to the waiting page.
- A lookup/poll error keeps a visible error and does not navigate based on stale admission. Successful rechecking can recover.
- Refreshing a valid admitted room obtains current guarded access. Refreshing an ended/cancelled room must not rejoin.
- Explicit guest leave remains on the existing left-meeting screen; do not automatically force the guest back into the room. Any deliberate rejoin must recheck current admission.
- Verify host controls and the existing guest end polling still behave correctly.
- If navigation fails, provide an accessible retry in the same tab without issuing credentials from the waiting page.

Gate: denied/expired access and errors remain understandable; leaving/ending does not cause unexpected automatic reentry.

## Phase D — release checks, deployment and manual acceptance

- Run affected guest component tests, guarded-conference tests and an updated browser journey on the production build; run typecheck, zero-warning lint and build. Broaden regression only for a demonstrated affected boundary or required release gate.
- Update the existing browser test that currently expects Join Meeting Now. Verify the URL transitions automatically, the number of client pages stays one, and the correct room is selected. Stub only provider initialization if avoiding an external conference during automated navigation tests; report that limit explicitly.
- Push the validated change when deployment is authorized and identify the exact commit. Confirm Vercel's current production build contains it before live testing.
- Use one available QA booking, host and client in separate browser sessions. If testing next week's booking early, ending it consumes that booking's upcoming state; do not reset an ended record.

Manual acceptance:
1. Client opens the exact guest booking link and sees Waiting.
2. Admin clicks Admit Client; without a guest click, the same guest tab transitions into the correct conference.
3. Verify both participant names and two-way audio. Allow microphone permission if the browser requests it.
4. Repeat the admission path using Admit & Join on another eligible QA booking.
5. Test refresh and explicit guest leave; it must not force reentry.
6. End for All; both participant screens reflect the end, and refreshing the guest room cannot rejoin.

Gate: exact deployed commit and manual results are recorded. Automatic entry is complete only after the real guest transition succeeds; no wider Module 12 sign-off is inferred.

## Scope and phase tracker

No new SQL migration is expected. Keep email confirmation/booking selection and Admin admission permissions established by the previous correction. No existing booking cleanup or reset is needed.

| Phase | Status | Completion evidence |
|---|---|---|
| A: expected behavior/reproduction | Complete | Six missing-behavior failures reproduced; 27 baseline/guard checks pass; see GUEST_AUTO_ENTRY_PHASE_A_RESULTS.md |
| B: automatic same-tab navigation | Complete locally | 36/36 focused tests; typecheck/lint PASS; see GUEST_AUTO_ENTRY_PHASE_B_RESULTS.md |
| C: recovery/lifecycle | Complete locally | 60/60 focused tests; typecheck/lint PASS; see GUEST_AUTO_ENTRY_PHASE_C_RESULTS.md |
| D: release/live test | Automated checks, GitHub delivery and Production deployment complete; real participant acceptance pending | Commit 3306b35; 60 focused tests and 5 production browser tests PASS; Vercel Production success and served assets verified; see GUEST_AUTO_ENTRY_PHASE_D_RESULTS.md |

After each phase, report what changed, test totals, remaining limitations and the next checkpoint. If Rommel requests one phase at a time, finish that phase and stop for his review.
