# Staging table coverage — release handoff

November 6, 2026, Asia/Manila. **Deployed, activated and verified in controlled acceptance; QA cleanup complete. Horace approval pending.**

Rommel authorized Phases 1–8 and asked to leave SQL Editor/operator changes until
later. The operator installed the coverage migration and the follow-up claim-isolation repair. Isolated Preview acceptance/cleanup, fresh compatible Production scheduled checks and guarded activation passed. Verified code is `7342f20`; the source is on coverage version 2, revision 4. Real Cal.com delivery, minute scheduling, Solar-only review/import/profile/refresh, reschedule/cancel and cleanup passed. Results and limits are recorded in `output/module13/staging-coverage/phase8/RESULTS.md`.

## What is ready

- Fresh inventory of all 22 token-visible tables in staging database 263.
- Sequential lookup of the populated Solar lead source and RHIE_Companies;
  blank Roofing/HVAC placeholders and empty Video Production Queue stay inactive.
- Exact source-table/row identity, shared matching rules, contact-email candidate
  discovery, manual review/selection, and one Refresh action.
- Retained scraped contact names, email, phone, website and location label.
  An unverified scraped phone is displayed as a source phone, not discarded or
  silently asserted to be a verified company business phone.
- Explicitly linked Contacts, Outreach, Activities, Services, Opportunities and
  Reply Events, with bounded source provenance and no full reply-body import.
- Compatible migration, read-only verification and separately guarded activation.
- Existing company profile safety, access checks, revisions/leases, manual blanks
  and protected-client boundaries retained.

See [the source contract](MODULE-13-STAGING-COVERAGE-CONTRACT.md) for exact table
roles and fields. Evidence/status: `output/module13/staging-coverage/STATUS.md`.

## Later operator/release sequence

1. Capture a fresh protected-history/source/schedule baseline before installation.
   The November 6 local-development baseline is historical evidence, not a future
   release baseline. Confirm the read token still covers the reviewed tables.
2. Run `supabase/migrations/20261106000100_baserow_staging_table_coverage.sql`
   in the existing project. This is one transaction. It leaves coverage version 1
   active and does not change Baserow, source binding, cutoff, schedules or clients.
3. Run `supabase/ops/VERIFY_STAGING_TABLE_COVERAGE.sql`. Verify the six columns,
   original source binding/cutoff/policy, inactive expansion, private RPC privileges
   and preserved existing profile references. Do not activate yet.
   Apply `20261106000200_baserow_profile_claim_isolation.sql` after the coverage
   migration and verify `VERIFY_BASEROW_PROFILE_CLAIM_ISOLATION.sql`. The booking
   claim must retain its match/refresh kind filter so profile jobs stay separate.
4. Deploy the tested compatible code to a controlled Preview that cannot claim
   shared production jobs or publish real clients. Use an isolated QA organization
   and source; the real organization remains version 1. Do not enable production
   workers in Preview by copying live settings. Verify ordinary authentication,
   permissions, source selection, one Refresh and protected corrections.
5. Record the exact code/deployment identity and deploy compatible Production code
   while expansion is still inactive. Check existing 847 refresh and worker health.
6. After deployment verification, use the release attestation documented at the top
   of `supabase/ops/ACTIVATE_STAGING_TABLE_COVERAGE.sql`, then run that file. Its
   transaction requires the existing binding/cutoff/business-phone policy and
   protections. It refuses outstanding enrichment/profile jobs or unexpired manual
   reservations. Let work finish; do not clear leases or force cancellation.
7. Perform a fresh labeled hosted acceptance with an operator-controlled attendee:
   normal booking, actual scheduled work, a Solar-only company requiring manual
   review, explicit selection/import, visible source phone, linked Refresh,
   preserved corrections/blanks, sourced/unavailable profiles, reschedule/cancel,
   read-only denial and cross-table ambiguity. Do not fabricate source data,
   contact real prospects or relabel fixture cases as live tests.
8. Cancel the QA booking, remove only its temporary event/hook, disable temporary
   membership/permissions, archive only fresh labeled QA records with history kept,
   and verify no unfinished QA jobs remain. Compare all protected history and
   existing Daily/email schedules/settings. Then finalize the report for Horace.

## Pause and recovery

If correctness is uncertain, pause the Baserow source/dispatch using the existing
Module 13 operations procedure, retaining its version and all saved history.
Do not switch databases, edit source rows, delete profiles, remove corrections,
or bypass a lease to recover. Daily/email jobs and Google/billing settings remain
outside this change.

Once Solar profiles exist, an old application that only understands table 847
must not run against active expanded coverage: it could interpret an unrelated
847 row with the same number. Keep compatible code and storage installed while
the integration is paused. Existing 847 links remain exact and refreshable through
the compatible release.

No new credential values are included in these files, and no new paid service is
required. Reuse the existing read-only Baserow token within its reviewed scope.

## Report state

The earlier email remains **on hold**. A new final completion claim needs the
hosted release and acceptance evidence above. Local tests, a local build and
read-only Baserow probes establish readiness in those scopes; they do not establish
that the expanded production workflow is operational or approved by Horace.
