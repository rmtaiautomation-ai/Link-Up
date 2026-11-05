# Module 13 production operations

Prepared October 31, 2026 · Asia/Manila. Release/activation status is recorded in
[the completion report](MODULE-13-COMPLETION-REPORT.md); this procedure alone is
not evidence that the integration is active.

Verified October 31: source and profiles active; cutoff 12:26:57 AM Asia/Manila;
minute job active with real queued-work HTTP 200/claimed 1 evidence for both
workers. See the completion report and latest read-only monitoring for current state.

## Configuration and release order

The five feature migrations through `20261030000300` are already applied.
`20261031000100_baserow_production_dispatch.sql` adds only the dispatch ledger,
fixed-destination dispatcher and sanitized service-only inspection functions.
It activates no source or schedule and rewrites no customer data.

Nine server-only Production settings are required: `BASEROW_ORG_ID`,
`BASEROW_API_BASE_URL`, `BASEROW_DATABASE_ID`, `BASEROW_TABLE_ID`,
`BASEROW_API_TOKEN`, `BASEROW_CRON_SECRET`, `BASEROW_CRM_ENABLED`,
`BASEROW_WORKER_ENABLED`, `BASEROW_PROFILES_ENABLED`. Use the existing application
Supabase, Cal.com, Daily, email and Google settings. The private Production import
contains only the nine Baserow values; do not import the earlier Preview file.

The source must bind the real organization `8ec2d578-6aa6-4b2f-8525-d8fa80703d6d`
to the reviewed Baserow origin, database 263/company table 847, mapping version 1
and reviewed schema hash. Keep the four Rally/Ivan IDs in `protected_client_ids`.
They must not be merged, reassigned, archived or enriched automatically. Ivan's
manual pipeline stage remains unchanged.

1. Prepare the intended source disabled, with no rollout cutoff yet.
2. Install the dispatcher and configure Vault `baserow_worker_origin` and
   `baserow_cron_secret`; the latter must match Vercel. Never expose values.
3. Release compatible application code while the source remains disabled. Verify
   public workers reject unsigned requests and valid worker requests return
   disabled. Check normal login, bookings, Daily and email operation.
4. Add optional company phone/email questions on the intended Cal.com event,
   preserving all existing fields and event settings. Company email is distinct
   from attendee email. Save a private pre-change snapshot for rollback.
5. Set `starts_at` once to the actual activation time and enable the reviewed
   source/profile controls. Repeated setup must preserve that cutoff. No bulk
   historical enrichment or website sweep belongs to this rollout.
6. Run [ACTIVATE_BASEROW_SCHEDULER.sql](../supabase/ops/ACTIVATE_BASEROW_SCHEDULER.sql)
   only after those checks. It touches only `robots-helper-baserow`.
7. Observe a distinct scheduled request's actual HTTP outcome for each worker,
   plus a controlled labeled production booking and authorized CRM controls.
   An enqueue or successful cron SQL run alone is insufficient.

The Company research panel now uses one **Refresh** action for source details and
profile processing, with automatic status checks. See
[the single Refresh workflow](MODULE-13-SINGLE-REFRESH.md) for matching, partial
failures and manual-review behavior.

## Routine checks

The November 5 final-review correction uses policy
`company-name-phone-city-v1`: company name and company business phone are the main
verification fields, with city as optional supporting evidence. Email stays
optional; mixed research/contact email is not a verified company-email key.
Missing verification never rejects an accepted booking: it requires company review.
Existing linked Refresh uses its saved row and retains corrections. Do not bulk
rematch historical clients or infer company evidence from personal contact data.

The source remains database 263/table 847, named **staging**, intentionally used
during testing as confirmed by Rommel. No claim that it is the future authoritative
live-prospect source is made. A source switch needs separate approval.

```powershell
node --use-system-ca scripts/check-baserow-lifecycle.mjs
```

This command is read-only and writes sanitized local evidence. `passed` means
inspection/access-boundary checks worked. `operational` additionally requires an
active schedule/source and recent successful actual HTTP outcomes for both
workers. Review `review_required`, `retry_pending`, `failed`, `lease_lost` and
`response_unavailable` individually; do not count them as completed enrichment.

The minute dispatcher sends at most one request to each worker. Each invocation
handles at most one job. A missing response holds another dispatch for 90 seconds;
job leases and current revision checks separately protect publication. Retries
use the existing bounded backoff. A backlog may take multiple minutes to drain.
Old dispatch receipts are pruned in batches of at most 1,000 after seven days.
The existing Daily and booking-email schedules are independent and preserved.

## Recovery and rollback

| Observation | Action |
| --- | --- |
| Worker 401 | Compare matching Vercel/Vault Baserow secret configuration locally. Do not change Daily/email secrets. |
| 503 or timeout | Check sanitized job/source status, schema binding and Baserow/website availability. Allow backoff; do not clear leases to force another publisher. |
| Company needs review | An authorized user clicks Refresh and reviews candidates before selection. Mixed research/contact Email is not a verified company-email resolver. |
| Website unavailable/restricted | Retain imported research and manual corrections. Retry an available official source later; do not bypass robots, TLS or destination guards. |
| Need to pause integration | Disable the exact source/profile controls and run [PAUSE_BASEROW_SCHEDULER.sql](../supabase/ops/PAUSE_BASEROW_SCHEDULER.sql). Already queued work may finish. |
| Need to resume | Restore compatible settings, verify the same source and preserved cutoff, enable controls, activate only its job and observe new actual HTTP outcomes. |
| Application regression | Pause Baserow first; roll back to the prior verified Vercel deployment. Keep additive SQL/imported history. No destructive down migration or duplicate-client cleanup. |

Normal booking and meeting history, pipeline stages, outcomes, notes and follow-ups
remain owned by Robots Helper. Baserow is read-only for company research/outreach.
No paid model or billing change is part of this release. Primary Admin approval
remains separate from implementation and testing authorization.
