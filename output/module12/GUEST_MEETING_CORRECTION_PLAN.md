# Module 12 guest meeting correction plan

Prepared October 13, 2026 (Asia/Manila).
Status: Rommel authorized checkpoints 6B.1–6B.6. Corrections implemented with targeted, real-database and local browser validation. Production deployment and real provider/audio acceptance remain 6B.7. Existing business records were preserved. See [Phase 1–2 results](GUEST_PHASE_1_2_RESULTS.md) and [Phase 3–6 results](GUEST_PHASE_3_6_RESULTS.md).
Parent checkpoints: Module 12 Phase 6B (guest journey), affected Phase 5 provider/lifecycle behavior, and Phase 9 integrated acceptance.

## Goal

A client reaches the intended booking, waits for an authorized person to admit them, joins the same conference as that person, and sees a correct ended/cancelled/expired state afterward. The client does not need an internal account or platform 2FA. Existing records remain available for history and diagnosis.

## Findings and limits

1. `app/guest/join/page.tsx` automatically looks up the `rh_guest_email` browser value and redirects without explicit confirmation. This code explains the reported silent redirect; the actual stored browser value was not inspected.
2. `lookupMeetingByEmail` prioritizes any `waiting`/`in_progress` row without checking whether a waiting booking expired, then falls back to any booking UID. Multiple results are selected without an explicit choice or deterministic live ordering. Current tests cover ordinary selection but not expired waiting rows or browser storage reuse.
3. Read-only database checks confirmed the screenshot's guest link belonged to an October 2 booking still marked Waiting, while the Admin entered the October 19 booking. The October 19 row was already Ended at inspection, with no `started_at`; entering the host room did not record a start/admission.
4. Admit Client still exists in `ClientMeetingCard`, conditional on the displayed row being Waiting. The October 19 row in the screenshot was Scheduled, so those buttons were not rendered. A host can enter a scheduled room without admitting a guest or changing its state.
5. The guest page ignores appointment expiration and can wait indefinitely. Arrival and admission handlers do not consistently surface failed updates. The Meetings subscription is mounted only when a client list is nonempty, explaining a possible need to refresh an initially empty page.
6. Host rendering uses `JaaSMeeting` with a signed token. Guest rendering constructs a direct `JITSI_DOMAIN` URL and does not issue a guest JaaS token. The actual production guest provider destination was not opened/verified. This is a separate code-level risk after admission, not the established cause of the screenshot's waiting state. [Official 8x8 integration](https://developer.8x8.com/jaas/docs/iframe-api-integration/) defines the JaaS domain and AppID/room format; [participant authentication](https://developer.8x8.com/jaas/docs/api-keys-overview/) requires signed participant JWTs.

Typing an email locates a booking; it does not prove ownership of that email. The fix must preserve server-side guest authorization and authorized admission. A separate verification/login redesign is outside this correction unless a demonstrated security gap requires it.

## How we will work

Implement one checkpoint at a time. For each: show what changed, run meaningful targeted tests, record the result and give Rommel a review/test checkpoint before starting the next implementation phase. Do not deploy intermediate changes that leave the guest UI and server responses incompatible. Deploy a coherent correction build for live acceptance after dependent checkpoints pass.

An automated PASS establishes its covered behavior only. The parent guest phase remains incomplete until the actual two-person live journey passes.

## 6B.1 — reproduce and establish the expected flow

Work:
- Read the relevant installed Next.js guides before writing application code.
- Use disposable fixtures: expired Waiting, future Scheduled, currently Waiting, In Progress, Ended and Cancelled. Include two bookings for the same email and the same email in two organizations.
- Reproduce browser reuse with an old saved email, expired booking selection and the missing admission buttons on the new Scheduled booking.
- Add failing regression cases for these observed defects. Separate code-proven issues from live provider behavior still unverified.
- Decide the identity/scope boundary for generic email lookup; do not expose a combined list of private organization appointments. Prefer the booking-specific link where generic lookup is ambiguous.

Completion gate: exact causes and failing cases are recorded; expected states and guest scope are explicit. No existing booking is reset or deleted.

## 6B.2 — stop the silent email redirect

Work:
- The plain `/guest/join` page requires explicit guest submission/confirmation.
- A remembered email may prefill the field but cannot initiate lookup automatically. Allow replacing it easily.
- A booking-specific URL remains a direct route to that booking. An email URL parameter can prefill without silently choosing a meeting.
- Show useful lookup/error/loading states without briefly presenting an editable form that then disappears due to stored-email lookup.

Tests:
- A saved old email does not redirect or mark a booking Waiting.
- Editing the prefilled email uses the newly submitted value.
- No saved email shows the normal form. Direct booking links still select their exact booking.

Completion gate: browser navigation never changes the selected booking without a deliberate action, except the explicit booking-specific link.

## 6B.3 — select a valid booking and handle expired links

Work:
- Share the booking eligibility rules across lookup, direct guest page, guest arrival and polling.
- Exclude Ended/Cancelled/Missed/Declined and expired Scheduled/Waiting bookings from generic selection. Handle `ended_at` consistently.
- Keep legitimately In Progress meetings available until an actual end; scheduled clock time alone must not terminate an active conference.
- One eligible booking can proceed after submission; multiple eligible bookings in the authorized scope offer clear dates/times for selection. Ambiguous organization scope directs the guest to their booking-specific link.
- Remove the fallback that can choose an expired booking merely because it has a UID.
- Direct expired/ended/cancelled links show the correct message and never announce a fresh arrival.
- Future bookings show their actual appointment date/time. Any stricter early-joining window is a separate product choice to agree before enforcing it; preserve deliberate early QA entry for this correction.

Tests:
- Expired Waiting plus next-week Scheduled chooses/offers the future booking, not the expired one.
- Multiple valid appointments are clearly distinguished; selection is stable across refresh.
- Expired direct links cannot become Waiting or issue conference credentials.
- A genuinely In Progress meeting is not rejected just because its scheduled end passed.
- Cross-organization email ambiguity does not reveal other organizations' bookings or rooms.

Completion gate: all guest entry paths choose only the intended eligible booking and explain unavailable bookings.

## 6B.4 — make arrival and admission reliable

Work:
- Eligible guest arrival changes the selected Scheduled booking to Waiting only if the database update succeeds. Duplicate arrivals are idempotent; a concurrent end/cancel cannot be overwritten.
- The Meetings page updates from an initially empty list; avoid duplicate realtime subscriptions. Keep Waiting clients visible in All/Today and avoid a confusing disappearance under Upcoming.
- Authorized Admins and assigned Team Leaders can admit under existing permissions; ordinary/unrelated users cannot gain admission authority.
- Admission changes Waiting to In Progress with `started_at` and confirms a matching updated row before offering guest conference access.
- Show errors from arrival/admission instead of treating a failed action as success. Update guest polling accordingly.
- Define a clear host path: opening the host room alone does not count as admission. Preserve explicit Admit Client / Admit & Join on the correct booking and make the required action visible to a host who has already opened the room.

Tests:
- Correct booking becomes Waiting and exposes admission controls.
- Authorized admission moves both screens to In Progress; unauthorized admission is denied.
- Failed/zero-row updates, network failures and concurrent end/cancel do not release the guest.
- Refresh and multiple host tabs retain consistent status.

Completion gate: Scheduled → Waiting → In Progress is a real, confirmed server transition with visible errors and clear host controls.

## 6B.5 — put guest and host in the same provider room

Work:
- Use shared provider/tenant/room selection for host and guest. Eliminate the guest's independent raw provider URL path when the host uses JaaS.
- For JaaS, issue a server-signed, expiring guest token scoped to the selected room only after admission. Guest is a participant, never a moderator, and gains no internal app membership.
- Keep private signing keys server-side; handle missing provider credentials clearly rather than sending guest and host to different providers.
- Avoid conference credentials being provided on the initial waiting-page response; validate the booking and current admission at the server boundary.
- Keep an explicit Join control if popup creation is blocked and preserve the separate-tab meeting workflow.

Tests:
- Host and guest use the same provider, AppID and room.
- Waiting/expired/cancelled/ended and foreign booking requests cannot obtain room access credentials.
- Guest token has room scope, expiry and no moderator privilege; private keys never appear in client output.
- Provider configuration failures and popup blocking have a usable error/action.

Completion gate: automated configuration/security checks pass. Actual two-person audio remains a required live check, not a simulated provider PASS.

## 6B.6 — synchronize end, leave and history

Work:
- End for All and existing host-leave behavior update provider and database consistently; display and recover from failed end requests.
- Guest refresh/polling sees actual Ended/Cancelled state and stops offering joins. Scheduled expiration is handled for unstarted bookings.
- Retain terminal-state protections; no join/arrival/admission can revive a finished meeting.
- Verify meeting duration/start/end and client history/activity without deleting records or fabricating missing history.
- Check admission controls do not break internal team meetings or direct calls.

Tests:
- End/cancel propagates to guest, Admin list and CRM.
- Ending failure cannot show a successful end while the server rejects it.
- Closing/reopening guest or host tabs has defined behavior; duplicate end requests are safe.
- Ended links cannot rejoin; ordinary guest leave cannot terminate the meeting for everyone.
- Focused internal meeting/call/role regressions pass.

Completion gate: consistent application state and preserved history; actual provider termination/disconnect results recorded during live acceptance.

## 6B.7 — deploy and run the actual guest journey

Before deployment:
- Run required typecheck, zero-warning lint and production build.
- Run the full policy/regression gate once the related changes are stable and focused browser coverage for the corrected entry/admission flow. Fix demonstrated failures, then repeat the affected checks.
- Push the coherent correction and confirm its exact commit is Current/Production in Vercel; GitHub push alone is not deployment evidence.

Rommel's live test:
1. Use one fresh QA booking and an assigned QA team. Keep host and client in separate browser profiles/devices; client uses a private window initially.
2. Follow the booking-specific link: check the right name/date and Waiting on the host's exact card.
3. Admit that client; confirm the guest leaves the waiting screen.
4. Confirm both participant names in the same room and two-way audio, mute and screen sharing. Hold beyond five minutes.
5. End for All; verify both screens/provider, list and CRM history. Reopening the link must not rejoin.
6. Repeat the generic email route with browser email remembered and another appointment for the same email, including an expired Waiting fixture.
7. Check cancelled/expired links, unauthorized admission, refresh/reconnect, host tab closure and errors.

Completion gate: record each result, deployment and evidence; Phase 6B/affected Phase 5 pass only after real entry/admission/audio/end works. Phase 9 still requires the broader connected workflow. No unsupported Production Ready declaration.

## QA data recommendation

Keep historical records. Use named QA appointments and cancellation/end workflows to retire test bookings. A private browser session isolates the cached-email issue without clearing unrelated browser data. Old Waiting fixtures must remain in automated coverage so the repair proves that multiple bookings work correctly.

Avoid deleting all meetings, rerunning the full schema, resetting ended bookings or creating many new Cal.com bookings while diagnosis is unresolved. No new SQL migration is planned unless implementation reveals a demonstrated database enforcement gap; any needed migration must be a focused forward correction.

## Progress tracker

| Checkpoint | Status | Required evidence |
|---|---|---|
| 6B.1 Reproduce/expected flow | Entry/selection reproduction complete | Five pre-fix failures; two expired-selection failures remain for 6B.3; provider/scope work still pending |
| 6B.2 Explicit email submission | Implemented; local validation PASS | 10 entry component cases and 3 production-build browser cases PASS |
| 6B.3 Booking eligibility | Implemented; automated/local browser PASS | Original expiry failures now pass; explicit choices and organization ambiguity protected |
| 6B.4 Arrival/admission | Implemented; database/browser PASS | Real concurrent arrival, authorized/denied admission, start timestamp and matching guest |
| 6B.5 Shared provider room | Implemented; credential/route checks PASS; live provider pending | Shared MeetingRoom, scoped nonmoderator guest JWT, unavailable-before-admission/after-end |
| 6B.6 End/history | Implemented; database/component PASS; provider termination pending | End idempotence, failure recovery, CRM history and internal meeting regression |
| 6B.7 Deployment/live acceptance | Release gates PASS; GitHub push authorized; production/live confirmation pending | 450/450 policy, 4/4 final-build browsers; see GUEST_RELEASE_HANDOFF.md |

After each checkpoint, report: what changed, expected behavior, tests/result, remaining limits and the next checkpoint. Leave user-confirmed live results separate from automated evidence.
