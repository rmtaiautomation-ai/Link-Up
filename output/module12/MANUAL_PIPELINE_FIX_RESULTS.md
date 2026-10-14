# Manual CRM pipeline correction

Scope: the three requested fixes for manual client stage/outcome changes. Automatic progression is excluded from this change.

## Cause and correction

1. The installed `clients` policies contained only `clients_select_org` (SELECT). An authenticated update could affect zero rows without an error. The old action still inserted a `pipeline_updated` activity. The forward SQL correction adds permission-scoped UPDATE access and records actual changes in the same database transaction.
2. The action now validates input, checks effective permission and responsible-team access, and verifies the returned saved row. The profile shows failures, keeps the previous values after failure, blocks overlapping requests, and uses the confirmed stage when changing an outcome. The CRM board renders refreshed active results instead of retaining an obsolete local copy.
3. Database and browser verification covers persistence, history, authorization and refresh/back-navigation/sign-in behavior. The tested application change is prepared for production delivery.

The user reported successful application of `APPLY_MODULE12_MANUAL_PIPELINE_FIX.sql`. It matches `supabase/migrations/20261014000100_module12_manual_client_pipeline.sql`, wrapped in a transaction. Existing client stages and historical activities were not rewritten.

Primary Admin can manage organization clients. Other users require `teams.manage_clients`; a permitted Administrator can manage organization clients, while permitted members/leaders are limited to their active responsible team. Database guards prevent identity/organization changes and restrict nonadministrator changes to pipeline fields.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Baseline authenticated Admin update before correction | Reproduced zero-row update | manual-pipeline-database-baseline.txt |
| Focused action/component/CRM tests | 22 passed | manual-pipeline-unit-tests.txt |
| Live database tests, isolated QA data | 12 passed | manual-pipeline-database-final.txt |
| Production-build browser journeys, isolated QA data | 3 passed | manual-pipeline-browser-final.txt |
| TypeScript | Passed | manual-pipeline-typecheck.txt |
| Scoped ESLint, zero warnings | Passed (exit 0) | manual-pipeline-lint.txt |
| Production build | Passed on isolated retry | manual-pipeline-build-retest.txt |

Browser verification exercised all seven manual stages, saved outcomes, page reloads, returning to a previously visited board with updated counts, logout/sign-in persistence, visible denial for an ungranted member, no false activity after denial, and the existing follow-up assignment/reassignment journey.

The first browser run failed only because the alert selector also matched Next.js's route announcer; the scoped selector passed on the final run. An initial native build worker exited unexpectedly; the isolated retry passed. The final browser run emitted a destination-stream-closed message during navigation; all assertions passed. Browser tests ran against the local production build connected to the corrected database, using disposable QA records rather than Ivan Kent or other real clients.

Existing false history entries remain as historical records. This correction does not consolidate duplicate client profiles, repair meeting links, or sign off the rest of Module 12. User acceptance on the deployed site remains to be checked after delivery.

## Delivery

Production deployment evidence will be recorded in `manual-pipeline-deployment-status.json`, including the exact application commit and Vercel deployment status.

After deployment: refresh Ivan Kent's profile, select Meeting Scheduled, then return to Client CRM. The same client should appear under Meeting Scheduled and retain that stage after refresh. If there are duplicate Ivan Kent profiles, check the specific profile changed; this correction does not merge those records.
