# Module 12 remaining QA — one phase at a time

> **Current checklist:** See [PHASE_BY_PHASE_MANUAL_TESTING.md](PHASE_BY_PHASE_MANUAL_TESTING.md) for Phases 0–10 and expected results. Mandatory 2FA was removed; email/password and Google sign-in are supported. Earlier MFA evidence is historical.

Use the original Module 12 specification and execution plan as the acceptance criteria. Record actual results and evidence; an untested item is not a PASS. Use dedicated QA accounts and records, never customer records. Do not put passwords, MFA QR codes, tokens, or private keys into evidence.

## First: database rollout and security retest (Phases 2–3)

- [x] Original missing-table audit reviewed; post-rollout `evidence/post-rollout/schema-audit.json` confirms all 17 tables available.
- [x] Rommel applied the original Module 9/Module 12 bundle and the small `APPLY_MODULE12_MEETING_RETURNING_FIX.sql` follow-up in SQL Editor. Do not rerun the full bundle on this existing project. The original bundle now also includes the follow-up for future fresh/missing-schema use only.
- [x] Expanded direct database retest: 5/5 PASS; complete policy/unit suite: 386/386 PASS. Evidence is in `evidence/post-rollout/`. Node uses `--use-system-ca`; certificate verification remains enabled.
- [x] Following the MFA removal migration, password-only Administrator access and meeting host creation pass, including a previously enrolled account using a fresh password session. Six direct database checks and 389 policy tests pass. Manual email/password and Google sign-in remain live checks; no platform MFA enrollment is required.
- [x] Unrelated private-call reads and cross-organization signal insertions rejected in real authenticated database tests.
- [ ] Test invitations: recipient email matching, token expiration/revocation, double acceptance, wrong organization/team, removed/suspended membership, role grants, and simultaneous requests. Verify no anonymous invitation enumeration.
- [ ] Verify settings save, notification preferences, invitation create/revoke/accept, and integration visibility now persist. Confirm Primary Admin cannot be removed, suspended, demoted, or transferred by an unauthorized user.

Nine direct settings/invitation persistence and security cases pass, including verified-recipient acceptance, team/audit creation, replay/wrong-email/expiry/revocation/foreign-team/Primary Admin/suspended-user denial. Complete UI and real-user workflows remain unchecked above.

## Chat, notifications and Read Aloud (Phase 4)

- [ ] With two QA accounts, send direct and team messages, replies, edits, deletes, and offline retries. Verify only participants receive messages and notifications; check reconnect and unread counts.
- [ ] Test Read Aloud with Primary Admin, explicitly granted Admin, ordinary Admin, Team Leader, Team Member, and guest. Removing the grant must remove every control. Confirm real browser speech, stop/resume, navigation, and keyboard operation in all required areas.

## Meetings and JaaS (Phase 5)

- [ ] Start a QA team meeting twice; verify one current room. Include simultaneous starts after SQL rollout.
- [ ] Join with two accounts/devices; test actual microphone, camera, screen sharing, direct calls, missed calls, and call logs.
- [ ] Keep a meeting running beyond five minutes and the previous two-hour boundary. Confirm it remains live until an actual end event.
- [ ] Host leaves and End for All: verify provider conference termination, database state, both participants, admitted guest, notification, dashboard and list state. Provider `endConference` requires moderator privileges and deployment support; a component test does not prove provider termination.
- [ ] Force a failed end request and verify recovery: the current end/leave callbacks still need validation for unsuccessful server-action results. A local “ended” screen must not be treated as proof that the database or provider ended the meeting.
- [ ] Refresh, close the host tab abruptly, reconnect, and attempt late joins. Record abandoned/stale rooms. Do not delete or consolidate existing business meetings without explicit approval.

## Cal.com, guest and CRM (Phase 6)

- [ ] Use a safe QA booking identity. When multiple organizations exist, configure server-side `CALCOM_ORG_ID` for the intended organization.
- [ ] Book, reschedule, cancel, retry webhook deliveries, and test duplicate/concurrent delivery. Confirm one client and the correct meeting, team, CRM activity and notifications.
- [ ] Try missing/invalid webhook signatures, invalid JSON, and wrong organization. Verify rejected requests do not alter data.
- [ ] Guest waits until admission, sees only its own meeting, loses access after end/cancel, and cannot access internal routes or another room.
- [ ] Check native date/time and timezone handling, expired meeting cards, client ownership, follow-up create/reassign/complete, notes, pipeline changes and history. A dedicated follow-up reassignment browser test has passed; the complete booked-client journey still needs evidence.

## Google Drive and Module 10 (Phase 7)

- [ ] Select a dedicated QA Drive folder before creating files. Verify service account and sharing permissions.
- [ ] Test permitted/denied attachment access, real file upload/open/download/delete, oversize and unsupported files, network failures, and cross-organization links.
- [ ] Test native Google document creation and formatting, save/reload, sharing, and intended cleanup. Verify voice record/preview/send/playback using real devices. These live file/voice tests were excluded from automated execution pending a safe destination.

## Accessibility, responsive UI and performance (Phase 8)

- [ ] Repeat required pages at 375, 768 and 1440 pixels in light/dark mode; test long names/messages, loading, empty, error and offline states.
- [ ] Keyboard-only navigation, visible focus, dialog focus/escape, screen-reader names, 44×44 targets, 16px text floor, zoom and low-vision usability.
- [ ] Measure contrast and real speech behavior; automated layout assertions alone do not establish WCAG compliance.
- [ ] Verify existing PWA install/startup/icon/reconnect behavior where supported and basic offline behavior where already implemented, as section 31 requires. Record unsupported/not-implemented cases explicitly; do not introduce new offline architecture. A redirected `/manifest` response is not proof of installability.
- [ ] Measure representative page load and interaction performance, including large lists, chat reconnect and active meetings. Record device, network and timing.

## Final gates (Phases 9–10)

- [ ] Rerun typecheck, zero-warning lint, production build, full Vitest, and full Playwright including the two live file/voice cases once safe.
- [ ] Perform the original specification's full realistic end-to-end journey, including invitations, team assignment, chat, meeting, booking, guest, CRM, Drive, notifications and Read Aloud. Record its connected 20 steps in `REAL_WORLD_JOURNEY_RECORD.md`; separate passing fixtures do not substitute for the complete live journey.
- [ ] Update the audit report and defect register with exact totals. Resolve every Critical/High defect and attach evidence.
- [ ] Rommel reviews and signs the report. Leave Primary Admin final approval blank until Horace supplies it. Production readiness remains NO until every required gate passes.
