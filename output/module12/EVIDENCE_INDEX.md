# Module 12 evidence index

> **Current authentication evidence:** [MFA removal implementation](MFA_REMOVAL_IMPLEMENTATION.md) and [`evidence/mfa-removal`](evidence/mfa-removal) supersede mandatory-MFA conclusions in earlier logs. Those earlier logs remain historical records.

Reviewed October 12, 2026 (Asia/Manila). Logs record earlier execution; they are not new live-integration tests. Recorded aggregate runs and isolated retests are kept separate. Phase 10 review checks evidence consistency without changing application code or business data.

Current rollout evidence is listed first. Earlier Phase 1/2/5/6/8/9/10 records below remain historical; the current source of status is `POST_ROLLOUT_RETEST.md` and the final report. The earlier report-verification JSON is retained as a pre-rollout snapshot; its document hashes do not certify later report edits.

| Current post-rollout claim | Evidence | Scope |
|---|---|---|
| Full policy/unit suite: 386/386 PASS, zero failures/skips | [Final full suite](evidence/post-rollout/full-policy-final.txt) | All 27 test files; corrected QA Admin fixture uses real MFA |
| Database boundaries and legitimate creation: 5/5 PASS | [Final database retest](evidence/post-rollout/database-final-retest.txt) | Four denial cases plus positive MFA host insert/RETURNING |
| Restored settings/invitations: 9/9 PASS | [Settings/invitation retest](evidence/post-rollout/settings-invitations-retest.txt) | Real persistence, acceptance/team/audit/replay and rejection boundaries; no emails sent |
| Auth/roles/teams: 77/77 PASS | [Affected regression](evidence/post-rollout/auth-role-team-regression.txt) | Real QA users and policies, not interface filtering |
| Actual simultaneous starts and end/restart: 1/1 PASS | [Concurrency retest](evidence/post-rollout/team-concurrency-retest.txt) | Concurrent authenticated inserts; does not establish provider/presence or legacy cleanup |
| Schema 17/17 available | [Post-rollout schema](evidence/post-rollout/schema-audit.json) | Previously missing three Module 9 tables restored |
| Fresh typecheck/lint/build and client-secret scan PASS | [Typecheck](evidence/post-rollout/typecheck.txt), [lint](evidence/post-rollout/lint.txt), [build](evidence/post-rollout/build.txt), [scan](evidence/post-rollout/client-secret-audit.json) | Zero-warning lint; exact configured credentials absent in 33 static client assets |
| Safe browser regression: 101/101 PASS | [Post-rollout browser log](evidence/post-rollout/browser-final.txt) | Production build on isolated QA port 3100; zero failures/skips; two live uploads excluded |
| Current duplicate inventory clear | [Read-only inventory](evidence/post-rollout/active-team-duplicates.json) | Zero active team rooms/duplicate groups; no business records changed; inventory is not an RLS authorization proof |
| Original reviewed rollout preserved | [Original SQL bundle](evidence/post-rollout/original-reviewed-bundle.sql) | SHA-256 matches the original Phase 10 evidence record; later follow-up is a separate migration |

### Historical audit evidence

| Claim | Evidence | Scope |
|---|---|---|
| 375 Vitest tests: 371 passed, 4 failed, 0 skipped | [Final Vitest log](evidence/phase-9/vitest-final.txt) | Full existing/new suite; four real database findings remain failures |
| 101 selected browser cases: 100 passed, 1 failed | [Full browser log](evidence/phase-9/browser-final.txt) | Two live file/voice cases excluded; one five-second MFA wait failure |
| MFA enrollment/direct-route/sign-out retest: 1 passed | [Isolated retest](evidence/phase-9/mfa-browser-retest.txt), [timing failure](evidence/phase-9/mfa-browser-timeout.txt) | Separate run with 15-second wait; does not rewrite full-run totals |
| Typecheck/lint/build | [Typecheck](evidence/phase-9/typecheck.txt), [lint](evidence/phase-9/lint.txt), [production build](evidence/phase-9/build.txt) | Recorded successful command exits; lint zero warnings |
| Fresh Phase 10 typecheck and zero-warning lint | [Typecheck review](evidence/phase-10/typecheck-review.txt), [lint review](evidence/phase-10/lint-review.txt) | Both command exit codes recorded as 0; application source unchanged during document review |
| Client credentials scan: no matches in 33 assets | [Scan result](evidence/phase-9/client-secret-audit.json) | Exact nonempty configured values in static JS/JSON/maps; no runtime/third-party log claim |
| Missing Module 9 tables | [Deployed schema audit](evidence/phase-2/deployed-schema.json) | Read-only relation availability; PGRST205, not an anonymous-invitation enumeration PASS |
| Role inventory | [Role inventory](evidence/phase-2/current-role-inventory.json) | Read-only; one active Primary Admin in the real organization |
| MFA application fix | [Before](evidence/phase-2/mfa-before.txt), [after and regression](evidence/phase-2/mfa-after-and-regression.txt) | Application assurance checks; database MFA remains open |
| Meeting authorization fix | [Before](evidence/phase-2/meeting-access-before.txt), [after and regression](evidence/phase-2/meeting-access-after-and-regression.txt) | Server query/action guards; deployed RLS remains open |
| JaaS token permissions | [Before](evidence/phase-2/jaas-before.txt), [security retest](evidence/phase-2/security-targeted-retest.txt) | Temporary keys/unit assertions; provider behavior not exercised |
| Meeting lifecycle corrections | [Host leave](evidence/phase-5/host-leave-after-and-regression.txt), [lifecycle](evidence/phase-5/lifecycle-after-and-regression.txt), [End for All](evidence/phase-5/end-for-all-after-and-regression.txt) | Component/action/query coverage; actual provider/disconnect/end-failure behavior remains open |
| Webhook validation | [Before](evidence/phase-6/webhook-before.txt), [after and regression](evidence/phase-6/webhook-after-and-regression.txt) | Mocked Cal.com requests; no external booking |
| Guest end-state polling | [Before](evidence/phase-6/guest-end-before.txt), [after and regression](evidence/phase-6/guest-end-after-and-regression.txt) | Component coverage; real admission journey not run |
| CRM follow-ups/profile queries | [Before](evidence/phase-6/crm-before.txt), [after and regression](evidence/phase-6/crm-after-and-regression.txt), [browser log](evidence/phase-9/browser-final.txt) | Dedicated client follow-up workflow; full booked-client journey not run |
| Responsive themes | [Phone/light](evidence/phase-8/dashboard-375-light.png), [phone/dark](evidence/phase-8/dashboard-375-dark.png), [tablet/light](evidence/phase-8/dashboard-768-light.png), [tablet/dark](evidence/phase-8/dashboard-768-dark.png), [desktop/light](evidence/phase-8/dashboard-1440-light.png), [desktop/dark](evidence/phase-8/dashboard-1440-dark.png) | Viewport screenshots plus final route matrix; actual contrast/low-vision compliance not established |
| PWA remains unverified | [Manifest probe](evidence/phase-8/pwa-manifest.txt) | HTTP 307 login redirect; no manifest/install/offline PASS |
| Starting user changes preserved | [Starting status](evidence/phase-1/starting-git-status.txt), [starting diff](evidence/phase-1/starting-diff-stat.txt) | Historical starting snapshot, not a clean-tree assertion |

Rommel applied the original [SQL bundle](APPLY_MODULE12_FIXES.sql) and [small meeting insert/RETURNING correction](APPLY_MODULE12_MEETING_RETURNING_FIX.sql); authenticated retests verify deployed behavior. The bundle now includes the follow-up for future missing-schema use only. Do not rerun it, or the full fresh-install schema, over this existing project.

Review controls: [Phase 10 checklist](PHASE_10_REVIEW.md), [remaining manual QA](MANUAL_QA_CHECKLIST.md), [20-step journey record](REAL_WORLD_JOURNEY_RECORD.md), [complete defect register](DEFECT_LOG.md), [audit report](MODULE_12_AUDIT_REPORT.md).
