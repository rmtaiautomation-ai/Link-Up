# Daily final-report evidence index

October 27 follow-up: [Phase 5 production release](../../daily-screen-sharing/phase5/README.md)
records the deployed extension, actual production sharing/audio/End checks and exact
QA cleanup. [Phase 4](../../daily-screen-sharing/phase4/README.md) retains its earlier
local-candidate/real-Daily scope. These do not relabel the original failures below or establish
Horace's final Module 12 audit approval. The original entries retain their dated scope.

Prepared October 27, 2026, Asia/Manila. The [final report](../DAILY_FINAL_CLOSURE_REPORT.md)
is the current closeout summary; dated earlier-phase documents retain their
historical scope and superseded setup/acceptance instructions.

| Evidence | What it establishes |
|---|---|
| [Phase 8 results](../phase8/results-summary.json) | Current accepted scope, separate automated/browser results, quality and operational observations. |
| [Actual scheduled acceptance](../phase8/scheduler-live-acceptance.json) | Real timer preserved an active room, then retired it after End; Daily 404 and cleanup/side-effect checks. |
| [Hosted grants](../phase8/hosted-grants.json) | Eight actual anonymous/authenticated denials and temporary QA-user cleanup. |
| [Provider audit](../phase8/provider-policy-audit.json) | Five sampled retired resources returned 404; no ready-room configuration pass was invented when no ready room existed. |
| [Session-usage estimate](../phase8/usage-estimate.json) | Read-only aggregate estimate, selected interval and explicit exclusions; not an invoice. |
| [Owner Overview observation](../phase8/owner-overview-observation.json) | Displayed sessions, participant-minutes, allowance and usage figures. |
| [Owner billing observation](../phase8/owner-billing-observation.json) | Current US$0.00 estimate and October 31 date; no portal URL/session secret stored. |
| [Owner group call](../phase8/owner-group-call-acceptance.json) | Three-person in-app functional pass reported for Friday October 23. |
| [Owner text-to-Drive confirmation](../phase8/owner-text-to-drive-acceptance.json) | Required document-saving path works; attachment transfer excluded by owner. |
| [Owner scope acceptance](../phase8/owner-scope-acceptance.json) | New-booking/audio scope, historical test-booking disposition and accepted usage/billing evidence. |
| [Phase 7 actual vendor lifecycle](../phase7-rollout/vendor-production-acceptance.json) | Real Cal.com API and automatic production webhook create/reschedule/cancel, stable internal identity and provider cleanup. |
| [Phase 7 hosted SQL](../phase7-rollout/hosted-migration-verification.json) | Six bounded hosted availability/anonymous-denial checks after owner migration application. |
| [Client meeting and host Leave follow-up](../phase7-rollout/results-summary.json) | Original owner observations, reproduced Leave defect, corrected regression and later both-side rejoin confirmation. |
| [Original email confirmation](../phase7-rollout/owner-email-confirmation.json) | Owner accepted the supplied original Cal.com email's booking details. |
| [Earlier actual SDK acceptance](../phase3/live-audio-results.json) | Synthetic remote audio, audio-only permissions and provider denial cases within that harness's scope. |
| [Earlier hosted audio verification](../phase3/hosted-results.json) | Hosted access/concurrency/token checks and exact resource cleanup; no human media claim. |
| [Final read-only verification](final-read-only-verification.json) | Scheduler active, recent scheduled HTTP 200 outcomes, public route/worker authorization smoke. |
| [Code/evidence consistency](code-evidence-consistency.json) | Fifteen recorded Phase 8 non-documentation files match their tested hashes. |

Full per-case runner output remains in ignored `test-results/daily-release/`:
`phase8-baseline.json`, `phase8-focused-final-green.json`, `phase8-playwright.json`,
`phase8-eslint-release.json`, `phase8-build.txt`, `phase8-scheduler-live.json`, and
`phase8-deployment.json`. Raw runner/private fixture artifacts are not promoted
into the shareable report. Initial failed attempts remain retained.

Test totals overlap across focused and baseline executions. The full baseline's
one Drive-dependent failure and the browser suite's three failures remain failures;
owner scope acceptance does not convert them into passes. Earlier POC results are
historical and are not added to final-suite totals.
