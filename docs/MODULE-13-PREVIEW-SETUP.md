# Module 13 controlled preview

**October 31 update:** Phase 9 production rollout is complete in its recorded test
scope. See [the completion report](MODULE-13-COMPLETION-REPORT.md). The Preview-only
instructions and earlier pending statements below describe the previous stage.

Branch: `module13-acceptance`. Target: the existing `robots-helper` Vercel
project. The production branch remains `main`; do not promote this preview.

The four Module 13 migrations are already applied. Hosted access and bounded
lease/idempotency checks passed. The isolated QA source is currently disabled.
There is no new Module 13 schedule. All four historical Rally/Ivan clients and
their associated history remain unchanged.

## Dashboard setup

1. Open the Robots Helper project in Vercel and inspect the deployment whose
   source branch is `module13-acceptance`. Confirm its environment is **Preview**.
2. In Settings → Environment Variables, scope the acceptance settings to
   **Preview**, specifically **module13-acceptance**. Do not select Production.
3. The operator receives a private local env file after the actual preview URL is
   known. Copy values locally into Vercel; never paste them into chat or GitHub.
   It supplies Supabase/Baserow credentials, a QA-only organization binding,
   separate preview secrets and disabled application booking-email sending.
4. Set `NEXT_PUBLIC_SITE_URL` to the actual controlled preview origin, then
   redeploy that same Preview branch. Do not guess an alias or use the live app
   origin for the acceptance flow.
5. If Vercel asks for account/email verification, the account owner must perform
   that step. If deployment protection blocks automated requests, resolve it
   through an operator-authorized, documented automation-access configuration;
   do not bypass a sign-in/security barrier or promote to production to avoid it.

Runtime names:

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`NEXT_PUBLIC_SITE_URL`, `SUPABASE_SECRET_KEY`, `CALCOM_ORG_ID`,
`CALCOM_WEBHOOK_SECRET`, `BASEROW_API_TOKEN`, `BASEROW_API_BASE_URL`,
`BASEROW_DATABASE_ID`, `BASEROW_TABLE_ID`, `BASEROW_ORG_ID`,
`BASEROW_CRON_SECRET`, `BASEROW_WORKER_ENABLED`, `BASEROW_CRM_ENABLED`,
`BASEROW_PROFILES_ENABLED`, `BOOKING_EMAIL_MODE`, and the existing Daily
configuration scoped to the QA organization if conference testing is included.

## Controlled acceptance

The existing source fixture is Baserow database 263/table 847/row 348,
**Dummy Test Roofing**. Baserow remains read-only. Its configured website
(`https://217roofing.com`) was restricted during the real-source test, so profile
unavailability is a verified negative case, not a positive profile result.

Before vendor testing, verify the deployed runtime target and use fresh, bounded
QA identities in the isolated organization. Activate only that QA source when
the preview is ready. Use an operator-controlled booking recipient, never the
prospect contact email from Baserow. Check real Cal.com delivery, matching,
deployed manual controls, team routing, replay/reschedule/cancel, and cleanup.
Actual scheduled HTTP outcomes remain a separate acceptance gate.

## Recorded validation

- Local policy/UI/SQL regression: 1,232 passed in 82 files; no failures/skips.
- Typecheck, repository lint and production build passed.
- Real Baserow → actual component/actions → local SQL/browser case passed;
  authentication/navigation/storage transport were controlled fixtures.
- Hosted access: 27 checks passed; disposable login removed.
- Hosted lease/idempotency races: 9 checks passed; QA source disabled, synthetic
  meeting cancelled, email work skipped, no provider room.
- Built Next proxy/worker HTTP boundary: 8 checks passed; unsigned POSTs denied,
  valid bearer reaches disabled handler, unrelated methods/paths retain login.

The new worker POST paths were corrected to reach their own bearer checks through
the Next proxy. Production activation, a real vendor-to-preview case, positive
accessible-site profile acceptance, optional company phone/email booking mapping
and final Primary Admin approval are not established by these results.

No paid AI rewriting, upgrade, billing change or Baserow write is authorized by
this preview. Profiles use labelled source text/excerpts.
