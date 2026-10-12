# Module 12 Defect Register

> **Supersession notice:** M12-002 records the former mandatory-MFA requirement. Horace withdrew that requirement on October 12, 2026. The approved-member email/password replacement and its validation are recorded in [MFA_REMOVAL_IMPLEMENTATION.md](MFA_REMOVAL_IMPLEMENTATION.md); the row remains for historical traceability.

Updated October 12, 2026 after SQL rollout. M12-002/003/004/005/010/017 pass deployed database retests; current active-team duplicate inventory is clear. Seventeen findings are recorded: sixteen fixed in their documented scope and one High finding (M12-009) still open. Full post-rollout policy/unit 386/386 and selected browser 101/101 pass. Live gates remain independent requirements.

## Summary

| Severity | Open | Fixed | Deferred | Accepted risk |
|---|---:|---:|---:|---:|
| Critical | 0 | 1 | 0 | 0 |
| High | 1 | 10 | 0 | 0 |
| Medium | 0 | 5 | 0 | 0 |
| Low | 0 | 0 | 0 | 0 |

## Defects

Common reproduction environment: local Next.js app with configured Supabase project, disposable `rh-test-*` two-organization role fixtures, allowlisted `demo.*@example.com` browser fixtures, Chromium. Date found: October 12, 2026. No real customer record is needed for these reproductions. Evidence paths are relative to this directory. Test credentials and MFA factors are not recorded.

| ID / phase / severity | Reproduction, expected and actual behavior | Root cause and change | Retest/evidence | Final status |
|---|---|---|---|---|
| M12-001 / 2 / High | Password-only Admin bypasses mandatory MFA application gate; expected enrollment/challenge before internal pages | Hardcoded test bypass in `lib/auth/access.ts` removed; assurance checks fail closed | `module12-auth.test.ts`: five reproduced failures became nine passes; `evidence/phase-2/mfa-before.txt`, `mfa-after-and-regression.txt`; browser enrollment gate/sign-out pass | Fixed (application layer only; see M12-002) |
| M12-002 / 2 / Critical | Password-only Admin's raw authenticated REST session can read business data; expected MFA enforcement below the UI | Deployed RLS/RPC helpers do not enforce AAL2. Prepared `20261012000200_module12_database_mfa.sql` adds restrictive policies and helper/RPC gates | `module12-database.test.ts` negative assurance case; final evidence in Phase 9. [Supabase MFA guidance](https://supabase.com/docs/guides/auth/auth-mfa) requires backend enforcement  Post-rollout: original security cases pass in evidence/post-rollout/database-final-retest.txt (5/5); schema and nine settings/invitation cases pass in post-rollout evidence. | Fixed — deployed by Rommel and verified with authenticated database retests |
| M12-003 / 2 / High | Unrelated same-org member reads a private call's room row directly; expected participant-only access. Unauthorized application join/end/status mutations also accepted before fix | Shared application `lib/meetings/access.ts` authorization added to queries/actions. Prepared database `can_access_meeting`/`can_manage_meeting` policies | Twelve focused application cases pass (`module12-meeting-security.test.ts`); direct REST failure remains. `evidence/phase-2/meeting-access-before.txt`, `meeting-access-after-and-regression.txt`, `database-before.txt`  Post-rollout: original security cases pass in evidence/post-rollout/database-final-retest.txt (5/5); schema and nine settings/invitation cases pass in post-rollout evidence. | Fixed — deployed by Rommel and verified with authenticated database retests |
| M12-004 / 2 / High | Caller inserts a call signal targeting a different organization's member; expected rejection without leakage/notification | Recipient organization not validated by deployed insertion policy. Prepared identity trigger and membership-scoped policy in security migration | `module12-database.test.ts` reproduces accepted cross-org signal; `evidence/phase-2/database-before.txt`  Post-rollout: original security cases pass in evidence/post-rollout/database-final-retest.txt (5/5); schema and nine settings/invitation cases pass in post-rollout evidence. | Fixed — deployed by Rommel and verified with authenticated database retests |
| M12-005 / 3 / High | Query/create invitation/settings/integration records; expected persisted Module 9 tables, actual PGRST205 unavailable relation | Module 9 migration missing on connected project. Prepared atomic `APPLY_MODULE12_FIXES.sql` includes it and removes unsafe anonymous invitation access; acceptance now atomic RPC | Read-only `evidence/phase-2/deployed-schema.json`; invitation test cannot create fixture. Deployment and full invitation/settings retests required  Post-rollout: original security cases pass in evidence/post-rollout/database-final-retest.txt (5/5); schema and nine settings/invitation cases pass in post-rollout evidence. | Fixed — deployed by Rommel and verified with authenticated database retests |
| M12-006 / 2 / High | Generate a normal participant JaaS token; expected nonmoderator, actual moderator default | `lib/meetings/jaas-jwt.ts` now defaults false; route grants moderator only to authorized host/client managers | RSA token tests: reproduced one failure, then two pass. `evidence/phase-2/jaas-before.txt`, `security-targeted-retest.txt` | Fixed locally; real provider authorization remains a gate |
| M12-007 / 6 / High | Webhook with missing secret accepted; malformed payload/ambiguous multi-org delivery unsafe. Expected fail closed and deterministic organization | Constant-time signature check, unavailable-secret 503, payload validation, explicit `CALCOM_ORG_ID`/ambiguity rejection and organization-scoped updates in webhook route | Nine targeted webhook cases and related regressions pass; `evidence/phase-6/webhook-before.txt`, `webhook-after-and-regression.txt` | Fixed locally; real Cal.com delivery not run |
| M12-008 / 6 / High | Add follow-up/notes/history then load client; expected visible persisted records, actual results silently empty | Invalid `auth_users!…` REST relationship joins replaced with authorized profile lookup in `lib/clients/queries.ts`; active membership filter corrected | Two focused CRM cases pass; dedicated client follow-up reassignment persists across refresh in browser. `evidence/phase-6/crm-before.txt`, `crm-after-and-regression.txt`, Phase 9 browser log | Fixed |
| M12-009 / 5 / High | Host leaves team meeting, End for All, admitted guest waits, three-hour live room queried; expected synchronized actual end/live state, actual stale guest, local hangup and read-triggered forced closure | Host leave calls end action, provider command changed to `endConference`, guest polling continues, query no longer bulk-closes rooms, shared lifecycle status and dashboard dedup | Focused leave/room/guest/query/lifecycle tests pass; `evidence/phase-5/` and `phase-6/guest-end-*`. [Jitsi command requirements](https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe-commands/) still need real moderator/provider verification; abrupt closure/legacy stale rooms unverified | Open — local fixes verified, full lifecycle gate incomplete |
| M12-010 / 5 / High | Start same team meeting twice; expected one room, actual two IDs | `createTeamMeeting` reuses authorized current room; advisory-lock database trigger prepared for simultaneous requests | Added repeated-start regression passes in `team-meeting-flow.test.ts`; `evidence/phase-5/lifecycle-before.txt`, `lifecycle-after-and-regression.txt`; concurrency/legacy rows not verified or changed  Post-rollout concurrent-start guard and end/restart pass (1/1) in evidence/post-rollout/team-concurrency-retest.txt; legacy duplicates still need review.  Read-only current inventory found zero active team rooms and zero duplicate groups: evidence/post-rollout/active-team-duplicates.json; no records changed. | Fixed — repeated/concurrent creation protected and current duplicate inventory clear; real provider lifecycle remains M12-009 |
| M12-011 / 8 / Medium | Header controls overflow/36px targets at 375px; notification panel overflows, dismissal lacks accessible behavior | Responsive header, 44px controls, mobile dialog bounds, labeled close and Escape/focus return fixed | Header/layout/browser audit and viewport/theme matrix pass. Screenshots `evidence/phase-8/`; initial failing browser logs under Phase 1 | Fixed |
| M12-012 / 2 / Medium | MFA setup/challenge sign-out submits to nonexistent API route; expected working logout | Forms now invoke existing authenticated `signOut` action | `evidence/phase-2/mfa-signout-before.txt`; isolated unenrolled-Admin browser case signs out successfully | Fixed |
| M12-013 / 4 / High | Authorized Read Aloud coverage disappears on empty Meetings page; expected readable overview in empty state | Meetings header includes authorized `ReadAloudButton`; dashboard card heading names no longer include nested controls | Full seven-role matrix and 375/768/1440 authorized-area cases pass in Phase 9 browser log | Fixed |
| M12-014 / 1,9 / Medium | Obsolete browser selectors, missing demo sign-in/MFA, streamed skeletons, duplicate message preview matches and managed-server shutdown obscure app results | QA-only real TOTP/session helper, isolated Primary Admin, dedicated CRM fixtures, current selectors/readiness waits; close menu after assertions; portable oversized file fixture; independent QA server | Final browser run 100 pass/one five-second sign-in wait failure; isolated MFA retest passes with 15-second allowance. Phase 9 `browser-final.txt`, `mfa-browser-timeout.txt`, `mfa-browser-retest.txt`. System CA fixes TLS without disabling verification | Fixed — timings retained honestly; database/live gates separate |
| M12-015 / 4,8 / Medium | Chat delivery icons have no accessible status; unread badge is 11px and chat text/controls fall below the 16px/44px requirements | Delivery icons labeled Sent/Delivered; unread badge and explicit small chat text enlarged; message options, quick reactions, attach, search and tabs reach 44px; search named | `evidence/phase-9/chat-before-accessibility-fixes/`; final browser delivery, 16px viewport matrix, accessible names and 44px targets pass | Fixed |
| M12-016 / 4,8 / Medium | Desktop chat panel occupies 81.25% at 1440px; Module 4 requires approximately 70% | Fixed 270px desktop sidebar in `ChatShell.tsx` changed to 30% at large widths; phone/tablet behavior retained | `evidence/phase-9/chat-people-pre-final-failures/`; final desktop light/dark width checks pass along with phone/tablet checks | Fixed |

| M12-017 / 5 / High | Valid MFA host can insert a meeting and read it later, but INSERT RETURNING fails with 42501 after original SQL rollout | SELECT policy's STABLE meetings lookup cannot see the inserted row in the same statement. Added direct host-row ownership check under organization/MFA guard in migration `20261012000300_module12_meeting_insert_returning.sql` | Before: `evidence/post-rollout/meeting-returning-reproduction.txt`; after Rommel committed the small follow-up: `evidence/post-rollout/database-final-retest.txt`, 5/5 pass including legitimate creation and all four denial boundaries | Fixed — deployed and verified |

Pending evidence, not established defects: real JaaS audio/video/screen share, Cal.com booking journey, Drive/native documents/voice, real speech/contrast/performance/PWA and complete real-world journey. See `MANUAL_QA_CHECKLIST.md`. No risk acceptance has been granted.

Historical record template:

```text
ID:
Title:
Date found:
Phase:
Environment:
Account/role:
Viewport/browser:
Severity:
Preconditions:
Reproduction steps:
Expected result:
Actual result:
Security/data impact:
Evidence files:
Root cause:
Files or migrations changed:
Targeted test added or updated:
Retest result:
Affected regression result:
Final status: Open / Fixed / Deferred / Accepted Risk
```

