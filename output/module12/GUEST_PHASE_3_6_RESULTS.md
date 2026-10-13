# Guest correction — Phase 3 through Phase 6 results

Date: October 13, 2026 (Asia/Manila).
Authorization: Rommel requested implementation of correction Phases 3–6.
Status: implemented locally; deployment and actual two-person provider/audio/end acceptance remain Phase 7. No fresh production-ready declaration.

Release addendum: the subsequent complete regression passed **450/450**, and all four focused browser checks passed against the final production build. See [release handoff](GUEST_RELEASE_HANDOFF.md). These supersede the earlier test-assertion failure below. Actual provider/audio acceptance remains open.

## Phase 3 — booking selection and expiration

- Shared guest eligibility interprets terminal state/ended timestamp, expires unstarted Scheduled/Waiting appointments, and preserves an actual In Progress meeting beyond its scheduled end.
- Generic email lookup excludes expired records and offers explicit dated choices for multiple valid bookings. An email shared across organizations must use a booking-specific link. LIKE wildcard characters are escaped.
- Removed the fallback to any booking UID; the two originally failing expired-selection regressions now pass.
- Direct unavailable links display Ended/Cancelled/Expired instead of announcing arrival or waiting indefinitely.
- Guest pages show the appointment date/time. No new early-entry cutoff was imposed: next-week appointments can still be used deliberately for QA.

## Phase 4 — arrival and admission

- Guest arrival uses a conditional update against the same booking's status, ended timestamp and schedule; it confirms a changed row. A concurrent cancel/end/reschedule cannot be overwritten.
- Repeated arrivals do not duplicate waiting notifications; active Admins are included among recipients.
- Admission checks existing role/team authorization, requires Waiting, rejects expired bookings, records started_at and confirms a returned row. Errors and zero-row results are not reported as success.
- Shared Admit Client / Admit & Join controls display errors, close reserved tabs on failed admission and offer a manual link if the popup is blocked.
- Controls are available on the correct Waiting card and inside an already-open authorized host room. Opening a host conference does not automatically admit the guest.
- A page-level organization-scoped meeting subscription runs even when the list begins empty, with visible-tab polling recovery. Waiting clients remain visible under Upcoming instead of disappearing when their state changes.

## Phase 5 — same provider and guarded conference access

- Guest waiting pages and status responses no longer serialize room identifiers or conference credentials.
- New `/guest/meeting/[bookingUid]/room` checks the exact booking and admission server-side before returning credentials. Admission is read again after signing to catch an end/cancel racing token creation.
- The guest and host use the same `MeetingRoom` provider component and room naming. The guest no longer constructs an independent raw provider URL.
- JaaS guest JWTs are signed, room-scoped, expire in ten minutes, have moderator=false and disable recording/livestreaming/transcription/outbound-call privileges. No internal user account is created.
- Configured JaaS with missing signing credentials fails visibly for both guest and host; it does not silently select a different provider.
- Join remains an explicit new-tab link. Guest room polling removes the conference when access is unavailable; ordinary guest leave cannot invoke the internal end action.

The JWT remains a bearer credential until expiry; application checks prevent obtaining new credentials after end. Actual provider conference termination and reconnect/token-expiry behavior still require the live Phase 7 check.

## Phase 6 — end, errors and history

- End uses a conditional update and confirms the affected row; terminal cancellation/decline/miss cannot be changed to a false end. Repeated ending is idempotent.
- Shared End for All waits for server confirmation before the provider command. A rejected server action leaves a visible error rather than claiming successful closure.
- Host own-ending updates defer automatic local unmount until the provider command can be issued. Provider errors retain a retry path; duplicate provider close events do not duplicate end requests.
- Guest polling reflects ended/cancelled/expired state and removes join access.
- Real QA database checks confirm the ended booking remains in the client's meeting history; no historical meetings were deleted/reset and no pipeline stages were rewritten.

## Evidence and exact verification limits

| Check | Result | Evidence / limit |
|---|---|---|
| Focused guest, admission, token, end and internal meeting regressions | 85/85 PASS, 11 files | [final targeted run](guest-phase-3-6-targeted-final.txt) |
| Real database guest suite | 8/8 PASS | Included in the full policy run; separately ran together with 8 internal team cases (16/16 PASS) |
| Full policy/unit run | 449 PASS / 1 test assertion FAIL, 450 total, 32 files | [full run](guest-phase-3-6-full-policy.txt). The failed assertion matched the end error text exactly after added retry guidance. Corrected to check the alert's content; final targeted run passes all 3 affected leave tests. No complete second full run is claimed; a fresh complete green run remains the deployment gate |
| Production-build entry browser tests | 3/3 PASS | [initial combined browser run](guest-phase-3-6-browser.txt) |
| Production-build guest/Admin journey | 1/1 PASS on retest | [journey retest](guest-phase-3-6-browser-retest.txt). Real DB and server actions, explicit appointment choice, Waiting, Admin admission, room denied before admission, room available after admission, end propagation and expired link |
| Initial journey attempt | Failed during lookup | Local server was restarted with --use-system-ca; retest passed. TLS verification was not disabled |
| Typecheck, zero-warning lint | PASS | Final implementation checked |
| Final production build | PASS | [build](guest-phase-3-6-build.txt) |
| Client credential scan | PASS, 32 assets, no configured credential matches | [secret scan](guest-phase-3-6-secret-audit.json); script's embedded date is historical, execution belongs to this October 13 run |

The browser journey retrieved conference route HTML through HTTP, so it verified server access and room selection without creating an external JaaS conference. Its end propagation used an authenticated QA database update; actual endMeeting server action/idempotence/history were covered by the separate real-database suite. These checks do not prove microphone audio, screen share or actual provider termination.

The final browser journey ran before the final small refinements to timezone formatting, start-only expiry filtering and own-host closure deferral. Targeted/full checks and the recorded final production build cover those refinements; repeat the focused browser gate on the release build during Phase 7.

## QA data and handoff

- All changes were exercised using disposable `rh-test-*` users/organizations and named QA clients/meetings. Cal.com customer bookings were not created or modified by these checks.
- Cleanup inventory confirmed zero remaining `rh-test-*` users and organizations. Existing customer meeting records were preserved.
- The temporary QA production server on port 3101 was stopped. No user development server was stopped.
- No SQL migration or schema reapplication is required for this correction at this point.
- Changes have not been committed/pushed/deployed in this checkpoint. Proceed to Phase 7 for the fresh full regression/browser gate, production commit verification and Rommel's actual host + client meeting test.
