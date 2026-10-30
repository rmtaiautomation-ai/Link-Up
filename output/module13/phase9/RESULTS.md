# Module 13 — Phase 9 production release completed

October 31, 2026 · Asia/Manila.

**Deployed, active and verified in the recorded production scope. Primary Admin
approval remains pending.**

Runtime release: `8d8ec7c5f5243d80c740d6fc72917a1a5c49a018`.
[Production deployment](https://vercel.com/ells-projects-d87f5258/robots-helper/5Drd2tJi7meapGdXLabV6cRybDmK).
[Live app](https://robots-helper-two.vercel.app).

| Execution | Actual result |
| --- | --- |
| Production release/workflow | **53 distinct checks passed / 0 failed.** Actual authenticated UI, signed vendor booking, CRM, optional answers, scheduled import/profile, reschedule/cancel and cleanup. [Evidence](production-workflow.json). |
| Actual scheduled work | Both workers returned **HTTP 200 / completed / claimed 1** for the initial booking import/profile. No manual worker request was used to complete that initial work after booking. [Timer evidence](scheduled-processing.json). |
| Public booking form | Existing event 7287892 shows both new questions as optional. Existing questions/settings retained. Public DOM/visual check passed; no additional booking submitted. [Fields](public-cal-form.json), [image](public-cal-optional-fields.png). |
| Hosted access boundaries | **8 new denials passed** for anon/authenticated dispatch, monitoring and private ledger access. [Evidence](hosted-dispatch-grants.json). |
| Production postflight | **7 checks passed**, including existing app access/Daily schedule. Four protected clients and history hashes remain unchanged. [Postflight](read-only-production-postflight.json), [hash comparison](historical-preservation.json). |
| Read-only operational inspection | **6 checks passed; operational true**, with active source/schedule and recent completed actual HTTP outcomes. [Evidence](latest-operations.json). |
| New dispatch SQL | **26 local tests passed** with simulated pg_net/cron transports, including preserved Daily/email jobs. [Result](dispatch-sql-tests.json). This local count is separate from the real timer evidence. |

Counts are separate executions/scopes, overlap in boundary checks, and are not
summed into a single global suite. Prior feature regression remains 1,251/84 files;
17 hosted fixture suites were excluded. The subsequent 66-test recovery run overlaps
that baseline. Historical failures and untested cases are not relabeled passed.

The production source/profile controls and `robots-helper-baserow` minute job are
active. The captured cutoff is **October 31, 2026, 12:26:57 AM Asia/Manila**
(`2026-10-30T16:26:57.633+00:00`); setup preserves it. No historical bulk import.
The new optional questions were added only after production credential/access
checks passed with the source disabled.

The connected production case used one hidden labeled event in the same authorized
Cal.com account, a fresh QA team and an operator-controlled attendee address. It
received a real signed webhook at the live app/real organization. This tests the
production path; the existing public event's team mapping was not changed. A
separate read-only visual/DOM check verified that event's actual optional fields.
No fresh media call, recipient inbox delivery audit or full Module 12 retest is
claimed by this run.

Cleanup passed: test booking cancelled, temporary event/hook removed, room absent
(GET 404), fresh QA memberships suspended. Only the fresh labeled QA client/team
were archived; their history and imported company remain for review. Production
source/schedule stay active. Existing four CRM duplicates, manual stages, histories,
Daily/email schedules, Google settings and billing were preserved. Baserow writes
and paid model calls: **0**.

Profiles are deterministic extractive summaries with source URLs/retrieval time,
not AI rewrites. Mixed research/contact Email remains excluded from verified
company-email matching. Duplicate-name phone matching, forced duplicate delivery,
source outages and remaining race scenarios retain their documented fixture/hosted
SQL scopes. Historical Drive/attachment automated findings and untested production
scenarios remain visible for release review.

Earlier execution details are retained: the initial SQL runner hit a native memory
error; one-thread WebAssembly compilation resolved that environment issue. The
first executable dispatcher run found an ambiguous SQL variable; it was corrected
before the 26-pass run and before production installation. Public-form inspection
initially captured a loading transition, then an exact time-slot assumption failed;
selecting the observed date and an available slot produced the final visible form.
An evidence-export script needed an async wrapper. Those harness attempts did not
alter product behavior or become reported passes.

- [Completion report](../../../docs/MODULE-13-COMPLETION-REPORT.md)
- [Operating and rollback instructions](../../../docs/MODULE-13-PRODUCTION-OPERATIONS.md)
- [Short email for Horace](HORACE_STATUS_EMAIL.md)
- [Source activation](source-activation.json)
- [Preserved event fields](cal-event-update.json)
- [Initial preflight](production-preflight.json)
- [Earlier runner error](dispatch-sql-tests-initial-runner-error.txt)
- [Earlier SQL failure](dispatch-sql-tests-before-variable-fix.json)

Primary Admin approval: ____________________  Date: ____________________
