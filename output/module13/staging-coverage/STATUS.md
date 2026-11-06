# Module 13 — staging table lookup update

November 6, 2026, Asia/Manila.

**Phases 1–8 are complete in the recorded scope. Expanded coverage version 2 is active on Production. The claim-isolation repair, fresh scheduled profile request and 31 distinct final Production checks passed. Both Preview and Production QA cleanup are complete; the updated final email is saved for Horace's review. His final approval remains pending. Verified code: `7342f20`.**

The workflow stays simple: check populated prospect tables in staging one by one,
collect the relevant details, and use the existing single **Refresh** button.
Do not stop at RHIE_Companies or silently accept a conflicting record from another
table. Empty tables and blank placeholders remain inactive.

## What the inspection found

- The read token can see **22 tables** in staging database 263.
- Solar Leads Master contains **8 named companies** not found by name in
  RHIE_Companies during inspection. The prepared lookup can now retrieve them.
- RHIE_Companies has **1,002 rows** in the captured inventory.
- Roofing/HVAC contain blank placeholders; Video Production Queue has no rows.
  They are excluded from this release as Rommel requested.
- Related contacts, outreach, activities, services, opportunities and replies are
  retrieved through reviewed explicit company relationships. Call/SMS state,
  sender settings and aggregate metrics do not become company identities.

## Horace's matching rule is preserved

Use company name and company business phone for automatic matching, with city
supporting the decision. Missing, conflicting or uncertain evidence goes to review.
Company email stays optional; mixed research email is not a verified company key.

Rommel confirmed that lead-table phones can be personal or business. The prepared
import **retains and displays those numbers**, along with contact names, email and
website. They are labeled **Source phone number** instead of silently filling a
verified business-phone field. An unknown phone type does not discard the source
data; it means an uncertain company association needs explicit selection.

## Phase status

| Phase | Result |
|---|---|
| 1 — Inspect staging | Complete within token-visible scope: all 22 schemas and bounded identity projections inspected, source/worker state captured and four protected clients fingerprinted. |
| 2 — Define the lookup | Complete for this release: sequential populated-source search, table-qualified identity, name/business-phone/city rule, explicit selection, contact-email discovery and field authority documented. |
| 3 — Storage and adapters | Installed and verified; guarded coverage version 2 activation retained the existing database binding, cutoff, matching policy and source protections. |
| 4 — Booking worker | Actual signed Cal.com delivery and minute-scheduled lookup found a Solar-only record, preserved the booking and correctly required review for its uncertain phone type. |
| 5 — Single Refresh | Preview and Production verified explicit non-Companies selection/import, exact linked refresh, visible scraped details, protected corrections/blanks and read-only controls. Confirmed cross-table replacement was verified in Preview. |
| 6 — Verification | Local regression, SQL, action/component/browser checks, typecheck, changed-file lint, Webpack production build and actual GET-only Baserow adapter probes passed in their recorded scopes. |
| 7 — Hosted release | Complete in recorded scope: 19 distinct latest-result Preview checks, claim-isolation correction, existing-coverage scheduled recheck, activation and 31 distinct final Production checks. Real reschedule/cancellation and Daily GET 404 verified; fresh QA access disabled/history retained and no unfinished QA jobs remain. |
| 8 — Final report | Updated [final email](../phase9/HORACE_STATUS_EMAIL.md), [results](phase8/RESULTS.md) and handoff saved. Nothing was emailed to Horace; his acceptance is pending. |

## Recorded verification

The initial local validation manifest is [phase6/validation.json](phase6/validation.json).
That merged baseline recorded **519 passing tests across 26 files**, with no failures or skips. The later corrected SQL file passed **29 tests**, replacing its overlapping 26-test result. Preview recorded 19 distinct latest-result checks; final Production recorded 31. These are separate scopes and are not added into one global test count.

- Actual read-only adapter probe retrieved Solar-only records and retained an
  available scraped phone; it also exercised existing-company linked research.
  This was **GET-only**, without hosted SQL publication or activation.
- Local Chromium checked one Refresh, source labels, equal row numbers across
  different tables, replacement consent, source-phone visibility, keyboard use,
  mobile layout and read-only controls. Actions/data were mocked in that fixture.
- A read-only postflight compared **14 protected-history table fingerprints** and
  the source configuration with the fresh baseline: unchanged in that scope.
- Phase 6 itself performed no hosted deployment or activation. The later release
  is recorded below. No Baserow writes, database switch, existing CRM consolidation,
  new paid service, billing change or existing schedule mutation was performed.

Earlier local fixture/SQL/browser failures were corrected before handoff. They are
described in [phase6/FIX_LOG.md](phase6/FIX_LOG.md), not relabeled as passing runs.
No deliberate live vendor outage or full Modules 1–12/media/inbox audit is claimed.

## Installed SQL and release files

1. [Compatible migration](../../../supabase/migrations/20261106000100_baserow_staging_table_coverage.sql).
2. [Read-only verification](../../../supabase/ops/VERIFY_STAGING_TABLE_COVERAGE.sql).
3. [Guarded activation — only after deployment checks](../../../supabase/ops/ACTIVATE_STAGING_TABLE_COVERAGE.sql).
4. [Installed claim-isolation correction](../../../supabase/migrations/20261106000200_baserow_profile_claim_isolation.sql).

Installation and activation are complete; no rerun is needed for this release. The [release sequence](../../../docs/MODULE-13-STAGING-COVERAGE-RELEASE.md) remains the operating reference.
The [source contract](../../../docs/MODULE-13-STAGING-COVERAGE-CONTRACT.md)
contains the complete table coverage matrix and exact field mapping.

The production source is on coverage version 2, revision 4, with its original database binding, cutoff, matching policy and minute schedule. All 14 compared protected-history tables remain unchanged. Horace's final acceptance of the expanded coverage is still pending.

## Release history

After initial SQL installation, a read-only check confirmed the new columns/private RPC, version 1 still active, anonymous denial, active schedule and unchanged protected history. The manual reservation table retained its broad service SELECT denial. Its table field was then verified through authenticated QA reservation receipts, without weakening privileges.

A fresh isolated QA organization/source was prepared for Preview. Commit `6ffd31b8100ef0f838e454aacea49db24f9877af` deployed on `module13-acceptance`; sign-in/control checks passed but its worker remained disabled. Existing-variable edits required Horace's account verification, so that configuration was not edited and its attempt was not counted as functional acceptance.

The alternative fresh `module13-staging-qa` Preview branch received its new settings through the permitted Add Environment Variable workflow. Its exact deployment and acceptance passed: real Solar GET/import, visible source phone, protected corrections and intentional blanks, exact linked refresh, confirmed cross-table replacement, sourced Companies profile, ordinary sign-in and read-only controls. The synthetic hosted SQL booking reached review through the deployed worker; no real Cal.com booking is claimed for Preview. Temporary source/access were disabled, the synthetic appointment cancelled and labeled history retained. Earlier helper assertion/timing failures remain recorded. See [phase7/preview-acceptance.json](phase7/preview-acceptance.json).

The first compatible Production check found the claim-isolation regression; it is retained as a failed attempt. Its repair passed 29 SQL tests, was installed by the operator and then passed a fresh scheduled Production request before activation. Verified release: [8ij8v2erAKaHdbe7VYr42rhXVVgw](https://vercel.com/ells-projects-d87f5258/robots-helper/8ij8v2erAKaHdbe7VYr42rhXVVgw), code `7342f207828df11142fa222e46aafa2836acca8f`. See [repair history](phase7/PROFILE_CLAIM_REPAIR.md) and [final Production acceptance](phase7/production-acceptance.json).
