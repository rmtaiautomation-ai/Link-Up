# Module 12 — phase-by-phase manual testing

Prepared October 13, 2026 (Asia/Manila).

Module 12 audits Modules 1–11 and fixes demonstrated defects. Features listed for testing below include existing functionality, not only newly added code. Each phase distinguishes the correction from the broader workflow to test. An unchecked item is not a PASS.

Current sign-in requirement: email/password plus Google, with no mandatory platform 2FA. Google-only accounts can use Google without having a platform password. The password form uses the account's email address; arbitrary username sign-in and password setup/recovery were not added by this change.

Latest recorded checks after MFA removal: 389/389 policy tests, 6/6 direct database checks and 4/4 focused authentication browser tests passed. The earlier complete safe browser run passed 101/101 before the later authentication changes. Restoring Google passed typecheck, lint and production build; these do not establish a completed real Google sign-in on the latest live deployment.

## Phase 0 — prepare the live test

Implemented work: repository/readiness inventory, test identities and evidence organization.

- [ ] Confirm Vercel's current production deployment contains `16f800c` (or a later commit including it), which restores Google sign-in.
- [ ] Use separate browser profiles/devices for host, member and guest. Choose dedicated QA teams, clients, bookings and a Drive folder.
- [ ] Identify Primary Admin, Admin with special permissions, Admin without them, Team Leader, Team Member and guest accounts. Use a second organization for isolation checks if available.
- [ ] Before creating new data, check the missing existing bookings, recent calls and activity reported after rollout. Record account, organization, expected record/date and actual screen. This is unresolved; the screenshot alone does not prove deletion.

Expected: the intended build and accounts are known, with existing-data visibility verified or logged as a defect.

## Phase 1 — baseline and test infrastructure

Implemented corrections: repaired obsolete fixtures, cleanup/selector/readiness issues and test timing; preserved TLS certificate verification.

- [ ] Open Dashboard, People, Teams, Chat, Meetings, Clients, Notifications and Settings; record errors or unexpected empty screens.
- [ ] Refresh each major page and confirm it loads consistently.
- [ ] Record deployment, browser/device and date so results are reproducible.

Expected: screens load successfully. Code typecheck, lint, build and automated suites are developer checks already recorded, not actions you need to perform through the website.

## Phase 2 — sign-in, permissions and security

Implemented corrections: restricted private meeting/call access; prevented cross-organization call signaling and participant/room identity changes; ordinary JaaS participants no longer default to moderators. Mandatory MFA was implemented historically, then deliberately removed. Google sign-in was restored alongside email/password.

- [ ] Sign in with email/password for an account with a password; confirm no QR or authenticator challenge.
- [ ] Sign in with Google using an approved account, including one without a platform password. Confirm the expected profile, role and organization, with no duplicate membership.
- [ ] Use a Google account without membership; expect the contact-admin access message and no internal data.
- [ ] Test incorrect credentials, sign-out and protected URLs after sign-out.
- [ ] Verify suspended/removed users are blocked; restored users regain intended access.
- [ ] Compare each role's allowed screens/actions. Try a restricted direct URL with a lower-privilege account.
- [ ] Confirm an Admin cannot remove/suspend/demote the Primary Admin or perform an unauthorized transfer.
- [ ] Confirm unrelated users cannot view/join/end a private call, and another organization's data remains inaccessible.

Expected: authentication identifies the user; membership and permissions still decide access. Backend/RLS and secret-exposure checks require developer verification in addition to UI testing.

## Phase 3 — People, Teams, Settings, invitations and audit

Implemented corrections: restored missing preferences, invitation and integration-status tables; removed anonymous invitation browsing; made verified-recipient invitation acceptance atomic with team membership and audit recording.

- [ ] Create/invite a QA person, change role/explicit permissions and assign them to one or multiple teams.
- [ ] Create, rename, archive and restore a QA team; add/remove members and confirm their access changes.
- [ ] Disable/restore a QA user and test authorized force sign-out.
- [ ] Save theme, notification and meeting-reminder preferences; refresh and sign in again.
- [ ] Check integration status visibility and authorized updates.
- [ ] Accept an invitation with the intended email; verify role/team assignment and audit event. Retry the same link.
- [ ] Test wrong-account, expired and revoked invitations; they must not grant access. Existing suspended/removed membership must not be restored by accepting a link.
- [ ] Check audit entries for administrative changes; ordinary users must not be able to rewrite them. Historical records must survive archive/removal.

Expected: allowed changes persist; rejected invitations/actions do not change access.

## Phase 4 — Chat, notifications and Read Aloud

Implemented corrections: restored authorized Read Aloud on empty Meetings pages; labeled message delivery states; enlarged chat text, unread badges and controls; improved chat search naming and desktop panel width.

- [ ] With two accounts, test direct/team messages, replies, edit/delete, reactions, sent/delivered states and unread counts without refreshing.
- [ ] Test removal from a team/private conversation, reconnect and existing offline/retry behavior.
- [ ] Check notification delivery, read/unread, click-through and preference behavior for chat, meetings and follow-ups.
- [ ] Test actual voice recording/playback and transcription where supported; test attachments together with Phase 7.
- [ ] Read Aloud: Primary Admin has access; Admin needs the explicit grant; ungranted Admin, Team Leader, Team Member and guest have no controls.
- [ ] Test actual speech, Stop, Escape, switching sections and pause/resume where available. Check hover, keyboard focus and mobile tap.

Expected: correct recipients receive content; private content stays private; Read Aloud follows permissions.

## Phase 5 — internal meetings and calls

Implemented corrections: shared meeting status/access checks, reuse of an active team room, database concurrent-start protection, dashboard deduplication, removal of read-triggered forced room closure, host-leave/end handling, provider end command and valid meeting INSERT RETURNING.

- [ ] Start an internal meeting directly from the app; no Cal.com appointment is needed for this test.
- [ ] Start it again, including simultaneous starts from two permitted accounts; expect one active room.
- [ ] Join with two accounts, then a late third participant; check notifications and join links from Chat/Meetings.
- [ ] Test direct calls, answer/decline/missed calls and recent-call history.
- [ ] Test microphone, mute, participants, meeting chat, raise hand and screen sharing; confirm no camera requirement.
- [ ] Confirm the meeting opens separately and the original app remains usable.
- [ ] Keep a room running beyond five minutes. The previous two-hour cutoff also requires a longer separate check.
- [ ] Test participant leave, host leave and End for All; verify all participant screens, provider room, database/list status and duration agree.
- [ ] Test refresh, reconnect, abrupt host-tab closure and attempted rejoin after end. An ended room must not remain active or be revived.

Expected: live rooms stay joinable until actually ended; ending synchronizes across participants and app history. Real provider termination/abrupt disconnect handling remains an open live gate (M12-009).

## Phase 6 — Cal.com, guest booking, CRM and follow-ups

Implemented corrections: webhook signature/secret and payload checks, deterministic organization selection, organization-scoped updates, CRM profile lookup fixes and continued guest polling after admission so end state propagates.

- [ ] Book a QA appointment through Cal.com. Verify correct time/timezone, meeting link, matched/new client, team/owner and notifications.
- [ ] Reschedule and cancel; check app records, client history and guest link behavior.
- [ ] Test guest link without an internal account: waiting room, authorized admission, audio and end/cancel access.
- [ ] Verify guest cannot open another room or internal routes.
- [ ] Check one client per email, notes, outcomes, activity, pipeline stages and meeting history.
- [ ] Create/reassign/complete/cancel follow-ups; check overdue status, responsibility and persistence after refresh.
- [ ] Archive/restore a QA client and check history is retained.

Expected: booking → guest meeting → CRM → follow-up works as one journey. Duplicate/concurrent webhook delivery, invalid signatures/payloads and cross-organization handling also need technical checks. Multi-organization Cal.com delivery requires the correct server-side `CALCOM_ORG_ID`.

## Phase 7 — Drive attachments and native Google Docs

Implemented work: regression/security coverage of the existing Drive and Module 10 workflows; no new Drive feature is claimed.

- [ ] Upload, open/download and retrieve a real QA attachment using a dedicated folder; test denied access, unsupported/oversize files and failed uploads.
- [ ] Record/send/play a real voice message on the intended devices.
- [ ] Send a long chat message containing a title, paragraphs, headings, lists, bold text and special characters; save it to Drive with an authorized account.
- [ ] Verify native Google Doc format, title/content, routing/fallback folder, optional footer, returned link and unchanged original message.
- [ ] Test duplicate-save behavior and audit entry; deny unauthorized users and cross-organization access.
- [ ] Check the document is private with correct inherited sharing; it must not have public/anyone sharing.

Expected: actual files/docs work and remain private. Live file/voice cases were excluded from the earlier safe browser run, so they are still manual gates.

## Phase 8 — usability, accessibility and resilience

Implemented corrections: responsive header, 44px controls, notification dialog bounds/close/Escape/focus return, chat typography/control sizes, accessible delivery labels and approximately 70% desktop chat panel width.

- [ ] Test major pages at phone 375px, tablet 768px and desktop 1440px in both themes; include long content and dialogs.
- [ ] Check no clipping/horizontal overflow, readable text, contrast, visible focus and usable touch targets.
- [ ] Navigate by keyboard; test dialogs/menu closing and focus return. Check zoom and low-vision usability.
- [ ] Test loading, empty, invalid/missing/archived record, expired invitation, permission denied, network and reconnect states.
- [ ] Check Dashboard upcoming/overdue data and updates between app tabs, Notifications, Chat and CRM.
- [ ] Test existing PWA installation/icon/startup/offline/reconnect behavior where supported; record unsupported behavior explicitly.
- [ ] Record obvious slow loads or interactions with device/network details.

Expected: workflows remain usable across devices and failures. Real speech, measured contrast/performance and PWA behavior are still live checks.

## Phase 9 — connected end-to-end retest

Implemented work: automated regression suites, client-secret scan and targeted retests of fixes. This does not replace live integration testing.

- [ ] Complete one connected journey: sign in → Dashboard → book client → assignment/notification → guest waits → admit → audio → end → CRM update → follow-up → Read Aloud → long chat → save native private Doc → link/audit → refresh/re-login.
- [ ] Repeat relevant access checks with an ordinary member and guest.
- [ ] Verify existing bookings, call history and activity visibility, including the reported rollout issue.
- [ ] Record any failure with steps and expected/actual result; retest after its fix. Developer final checks cover build and automated regressions.

Expected: workflows work together on the deployed build, with no unresolved Critical/High defect.

## Phase 10 — report and Horace review

Implemented work: defect register, evidence index, audit report, rollout/retest records and handoff documentation.

- [ ] Record each manual case as PASS, FAIL, or NOT TESTED, with account/role, deployment, date and evidence.
- [ ] Update remaining defects and readiness assessment; do not treat untested integrations as passed.
- [ ] Rommel reviews the results; Horace supplies final approval.

Current limit: code and automated evidence exist, but complete live readiness is not established. Missing-data visibility and the outstanding live gates must be resolved before declaring everything verified.

## Result template

```text
Phase / test:
Deployment:
Account / role / organization:
Browser / device / date:
Steps:
Expected:
Actual:
Result: PASS / FAIL / NOT TESTED
Evidence / issue:
```

Keep credentials, tokens and private keys out of evidence. Use QA records for actions that change roles, invitations, bookings or files.
