# Module 13 — staging table lookup update

November 6, 2026, Asia/Manila.

**The schema update is installed and verified. Expanded coverage is still inactive. The code is locally tested; Preview settings and deployment checks are the next step. No expanded Production activation has occurred.**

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
| 3 — Storage and adapters | Prepared and locally tested. Compatible migration leaves existing coverage active until a guarded activation. Hosted schema installation has now been verified; coverage remains version 1. |
| 4 — Booking worker | Prepared and tested through actual local SQL booking intents, leases, publication/review and stale-source cancellation. No new live vendor booking performed. |
| 5 — Single Refresh | Prepared and tested: non-Companies lookup/selection, exact linked refresh, visible scraped phone, confirmed replacement, corrections/blanks and read-only controls. |
| 6 — Verification | Local regression, SQL, action/component/browser checks, typecheck, changed-file lint, Webpack production build and actual GET-only Baserow adapter probes passed in their recorded scopes. |
| 7 — Hosted release | **In progress:** operator migration/verification passed. Isolated Preview settings/checks, compatible Production deployment, guarded activation, real scheduled acceptance and QA cleanup remain. |
| 8 — Final report | **On hold:** release guide and progress draft saved; final completion email requires Phase 7 evidence. Nothing was emailed to Horace. |

## Recorded verification

The final validation manifest is [phase6/validation.json](phase6/validation.json).
The broad Baserow regression passed 509 tests in 25 files. The latest merged result is **519 passing tests across 26 files**, with no failures or skips. Later SQL/operator, source-scope and server-action checks replace overlapping file results rather than adding repeated executions together.

- Actual read-only adapter probe retrieved Solar-only records and retained an
  available scraped phone; it also exercised existing-company linked research.
  This was **GET-only**, without hosted SQL publication or activation.
- Local Chromium checked one Refresh, source labels, equal row numbers across
  different tables, replacement consent, source-phone visibility, keyboard use,
  mobile layout and read-only controls. Actions/data were mocked in that fixture.
- A read-only postflight compared **14 protected-history table fingerprints** and
  the source configuration with the fresh baseline: unchanged in that scope.
- No Baserow writes, database switch, existing CRM consolidation, new paid service,
  billing change, scheduled dispatch mutation or new production deployment occurred.

Earlier local fixture/SQL/browser failures were corrected before handoff. They are
described in [phase6/FIX_LOG.md](phase6/FIX_LOG.md), not relabeled as passing runs.
No deliberate live vendor outage or full Modules 1–12/media/inbox audit is claimed.

## Files for the later SQL/release step

1. [Compatible migration](../../../supabase/migrations/20261106000100_baserow_staging_table_coverage.sql).
2. [Read-only verification](../../../supabase/ops/VERIFY_STAGING_TABLE_COVERAGE.sql).
3. [Guarded activation — only after deployment checks](../../../supabase/ops/ACTIVATE_STAGING_TABLE_COVERAGE.sql).

**Do not run activation yet.** Follow the [release sequence](../../../docs/MODULE-13-STAGING-COVERAGE-RELEASE.md).
The [source contract](../../../docs/MODULE-13-STAGING-COVERAGE-CONTRACT.md)
contains the complete table coverage matrix and exact field mapping.

The current production integration remains unchanged. Horace's final acceptance
of the expanded coverage is still pending.

## Operator installation confirmed

The operator reported SQL completion. A fresh read-only check confirmed the new source columns and private revision RPC, version 1 still active, anonymous RPC denial, the existing schedule active, and all 14 compared protected-history tables unchanged. The manual reservation table correctly denies broad service SELECT access; its new field will be verified through an authenticated QA reservation instead of weakening privileges.

A fresh isolated QA organization/source has been prepared disabled for Preview. The four-variable Preview-only import is awaiting the operator; the current live source remains unchanged.
