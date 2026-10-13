# Guest meeting correction release handoff

Date: October 13, 2026 (Asia/Manila).
Scope: explicit guest email submission, valid/multiple booking selection, confirmed arrival/admission, shared guest/host JaaS room, and visible ending failures/history preservation.

Rommel authorized the GitHub push so he can perform the live test. Release verification passed: full policy/unit 450/450 across 32 files, focused production-build browsers 4/4, typecheck, zero-warning lint, production build and client credential scan (32 assets, zero matches). GitHub push and Vercel production deployment are separate states; production must show the correction commit before manual acceptance.

Evidence: [full regression](guest-release-full-policy.txt), [focused browser run](guest-release-browser.txt), [production build](guest-release-build.txt), [client-secret scan](guest-release-secret-audit.json). Earlier failing runs remain historical diagnostic evidence; this release run supersedes their verification status.

## Use the existing upcoming booking

The scheduled date being next week does not prevent this QA test. Use the existing booking if it remains Scheduled or Waiting with a future appointment time. The correction permits deliberate early guest arrival; no new early-entry cutoff was added.

1. Confirm the correction's commit is current in Vercel Production, then refresh the website.
2. On the Admin Meetings page, locate the exact future booking and use Copy Guest Link.
3. Open that link in a separate private browser window as the client.
4. Confirm the correct title/date and Waiting status. The same Admin card should expose Admit Client / Admit & Join.
5. Admit the client, then click Join Meeting Now on the guest screen. Verify both participants and two-way audio in the same room.
6. Check mute/screen share and stay beyond five minutes.
7. End Meeting for All, check both screens and CRM history, then verify the old link cannot rejoin.

Ending a test marks that booking Ended even if its original appointment time is next week. It cannot then serve as a future appointment. If the booking is already Ended/Cancelled, do not reset it; use another QA booking. Existing meeting records were not deleted or reset by this release.

No SQL application is needed for these corrections. Platform 2FA remains removed, and email/password plus Google sign-in remains supported.

## Acceptance status

Local code/database/browser verification does not establish actual JaaS microphone/audio, provider termination or reconnect behavior. Those live checks remain open until Rommel supplies the result.
