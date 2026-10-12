# Module 12 post-rollout retest

> **Later authentication change:** Horace withdrew mandatory platform 2FA on October 12, 2026. The forward removal migration was applied and passed 6/6 direct database, 389/389 policy, and 4/4 focused browser checks. See [MFA_REMOVAL_IMPLEMENTATION.md](MFA_REMOVAL_IMPLEMENTATION.md). Earlier MFA results in this file are historical.

Date: October 12, 2026 (Asia/Manila).  
Current overall result: **FAIL — targeted database checks pass; full regression/live gates incomplete**.
Production Ready: **NO**.

This record supersedes pre-rollout database findings where a newer retest is listed. The previous 375-test and 101-case browser runs remain historical evidence; they do not establish a full post-rollout regression PASS.

## Verified changes

- Rommel reported applying `APPLY_MODULE12_FIXES.sql` in Supabase SQL Editor.
- All 17 audited tables are available, including the three previously missing Module 9 tables: [schema audit](evidence/post-rollout/schema-audit.json).
- Four original direct database boundaries now pass: privileged password-only REST denial, anonymous invitation denial, unrelated private-call read denial, and cross-organization signal insertion denial. The expanded five-case suite also checks legitimate MFA-verified host creation: [positive and negative checks](evidence/post-rollout/database-positive-and-negative.txt).
- Nine restored settings/invitation cases pass: own preferences persistence/privacy, integration status isolation/write denial, verified-recipient atomic acceptance with team/audit event and replay rejection, wrong-email rejection, expired/revoked denial, Primary Admin grant denial, foreign-team denial and suspended-member protection: [settings/invitation retest](evidence/post-rollout/settings-invitations-retest.txt).

## New regression — M12-017 (High, now fixed)

The original Module 12 SELECT policy queried `can_access_meeting(id)`, a STABLE function reading the meetings table. A valid MFA-verified host can insert without RETURNING, then read the committed row, but cannot insert and return its ID in one request. This affects the app's meeting-creation path. Evidence: [diagnostic](evidence/post-rollout/database-diagnostic.txt), [focused reproduction](evidence/post-rollout/meeting-returning-reproduction.txt).

This is a regression in the SQL prepared during the audit. The expected positive path is kept as a new failing test rather than bypassed. PostgreSQL documents that [STABLE function commands do not see changes from the calling command](https://www.postgresql.org/docs/current/spi-visibility.html). The observed behavior is consistent with that visibility rule.

Prepared correction: [APPLY_MODULE12_MEETING_RETURNING_FIX.sql](APPLY_MODULE12_MEETING_RETURNING_FIX.sql), also recorded as migration `20261012000300_module12_meeting_insert_returning.sql`. It checks host ownership on the policy's current row while retaining organization membership/MFA checks and the existing participant access helper.

The first reported follow-up did not change the installed policy: the next test failed and the SQL readback screenshot still showed only `can_access_meeting(id)`. Rommel then ran the exact small correction block. The next authenticated retest passed all five cases, including legitimate creation and the four original denial boundaries. Do not rerun the full original bundle on the existing database.

Current expanded database result: **5 passed / 0 failed / 0 skipped**: [final database retest](evidence/post-rollout/database-final-retest.txt). Authentication/role/team regression: **77/77 pass**. Real simultaneous team starts and end/restart: **1/1 pass**: [concurrency evidence](evidence/post-rollout/team-concurrency-retest.txt). Fixture suites remain sequential because cleanup shares disposable namespaces.

Read-only current inventory found **zero active team rooms and zero duplicate groups**: [inventory](evidence/post-rollout/active-team-duplicates.json). No existing records changed. Combined with repeated-start and real concurrency/end-restart coverage, M12-010 is closed in this scope. Provider termination, abrupt disconnects and broader stale-state behavior remain open under M12-009.

The first complete post-rollout run had **385 passed / 1 failed / 0 skipped (386 total)**. Its sole failure was an older granted-Administrator fixture signing in without mandatory MFA. That fixture now enrolls/verifies a real QA TOTP factor before permission assertions; password-only denial remains tested separately. The final complete rerun passed **386/386, zero failed/skipped, 27 files, 193.84 seconds**: [complete policy regression](evidence/post-rollout/full-policy-final.txt).

Fresh production build, typecheck, zero-warning lint and configured-secret scan (33 client assets, no matches) pass. The complete safe browser run against the production build passed **101/101, zero failed/skipped, 10.4 minutes**: [browser results](evidence/post-rollout/browser-final.txt). Two live file/voice upload cases remain excluded pending a safe integration destination. The isolated QA server on port 3100 was stopped after testing; no user dev server was stopped.

QA server output included “The destination stream closed early” messages during repeated automated navigation/context closure. The browser route matrix recorded no page exceptions and all selected cases passed. These server messages were observed, not classified as a reproduced functional defect; production performance/stability review remains incomplete.

## Still required

1. Corrected SELECT policy and all five database cases: verified.
2. Full policy/unit and safe browser regressions are complete: 386/386 and 101/101 PASS. Live upload cases remain excluded, not passed.
3. M12-010/017 are closed; real provider meeting lifecycle and broader stale-state behavior still need evidence to close M12-009.
4. Finish live integrations, accessibility/performance/PWA, the connected 20-step journey and actual final reviews.

Security/schema defects M12-002/003/004/005 have passed their focused database retests. Broader UI/live gates remain independent requirements. No real customer records or external booking/Drive files were created for these retests.
