# Module 13 — coverage across staging tables

Prepared November 6, 2026, Asia/Manila.

**Status: Phases 1–5 are prepared locally; Phase 6 local checks pass. Phase 7 hosted schema installation is verified; isolated Preview/release/acceptance and Phase 8 final completion report remain pending. Rommel authorized all eight phases and asked to leave SQL Editor changes until later. Application changes have not yet been pushed or deployed; expanded coverage remains inactive.**

## November 6 decisions and current handoff

The fresh inspection found 22 token-visible staging tables. Rommel confirmed that lead-master Field 1 contains company names, while scraped phone numbers can be personal or business. Follow Horace: preserve/import those numbers, but use confirmed company business phones for automatic verification and city as support. Uncertain associations require review.

Focus on populated, usable sources. Solar has eight named prospects absent from RHIE_Companies; Roofing/HVAC have only blank placeholders, and Video Production Queue is empty. Those empty sources remain inactive. Searches walk populated prospect tables sequentially and collect results before choosing, so competing records are visible.

See [the current contract and all-table coverage matrix](MODULE-13-STAGING-COVERAGE-CONTRACT.md), [release instructions](MODULE-13-STAGING-COVERAGE-RELEASE.md), and [implementation status](../output/module13/staging-coverage/STATUS.md). The original plan below remains the phase checklist; these current source decisions supersede its proposed empty-table examples.

## Objective and correction to the earlier scope

Rommel clarified that a prospect's relevant information may be in several tables
inside **staging**, not only RHIE_Companies. The current deployed matching entry
point is RHIE_Companies (847), with its configured linked research tables. It can
miss a prospect present only in a lead-master or other unconfigured table.

The earlier discovery inspected 21 schemas but classified Solar, Roofing and HVAC
lead tables as outside automatic matching and did not inspect Video Production
Queue rows for this purpose. That classification must be revisited. Historical
tests remain valid for their recorded scope; they do not prove database-wide
prospect coverage. The earlier final email is on hold pending this correction.

The target is **all relevant prospect sources and their verifiable connected
information in database 263**, using one Refresh button and the automatic booking
workflow. Each table needs a documented role and actual field mapping. An
operational table is not automatically a company directory, but it must not be
excluded without examining whether it holds relevant prospect associations.

## Rules that apply throughout

- Stay within the reviewed Baserow instance and staging database **263**;
  workspace supplied by Rommel is **158**. Do not switch databases.
- Baserow remains read-only: GET requests only, no schema additions, updates,
  merges or cleanup. Tokens and private prospect contents stay out of reports.
- Company name + **company business phone** are the main automatic verification
  fields. City supports disambiguation. A personal contact phone is not silently
  promoted to company phone. Unknown or mixed phone meaning requires review.
- Contact email can locate contact evidence, but alone cannot prove company
  identity, collapse records, replace the attendee or bypass company verification.
  Company email remains optional; the mixed research field is not verified proof.
- Preserve table and row identity: `(instance, database, table, row)`. Row 54 in
  one table is not row 54 in another. Repeated rows are not automatically one
  company merely because name, email, website or phone overlaps.
- Never hide competing candidates by returning the first table's result. No
  match is conclusive only after all configured matching sources were checked
  completely and safely. An unavailable required source means incomplete/retry
  or review, not a manufactured unique match.
- Preserve manual corrections, intentional blanks, booking/contact identities,
  meetings, pipeline, outcomes, notes and follow-ups. Existing links keep their
  source identity; no bulk historical rematching is included.
- The four protected Rally/Ivan CRM records remain unchanged, including Ivan's
  `meeting_scheduled` stage. The new paths must retain the same protection.
- Keep authorization, organization isolation, source validation, cache scope,
  rate limits, leases, revision checks, bounded retries and website safeguards.
- No new paid service, billing change or unrelated application changes.

## Phases and checkpoints

| Phase | Result | Status |
|---|---|---|
| 1 | Fresh staging inventory and coverage-gap report | Pending |
| 2 | Approved mapping, identity and matching contract for multiple tables | Pending |
| 3 | Compatible source storage and read-only adapters | Pending |
| 4 | Automatic booking lookup and bounded background processing | Pending |
| 5 | Single Refresh, review and source-aware display | Pending |
| 6 | Automated, SQL, authorization and browser validation | Pending |
| 7 | Controlled release, live acceptance and cleanup | Pending |
| 8 | Corrected short final report and handoff | Pending |

### Phase 1 — inspect every staging table and establish actual coverage

1. Capture a read-only baseline of the deployed app/source, schedules and the
   four protected records/history before changing anything.
2. Refresh the token-visible database-263 table inventory and field schemas.
   The historical inventory is a starting point, not proof of today's schema.
   A permission failure must be recorded as uninspected, not an empty table.
3. Review each table's purpose and minimal relevant projections. Inspect field
   IDs/types, record links, company/contact identifiers and representative value
   shapes without exporting full rows, message bodies or unnecessary personal data.
4. Prioritize Video Production Queue 840, Solar Leads Master 841, Roofing Leads
   Master 842, HVAC Leads Master 845, RHIE_Companies 847 and Contacts 852.
   Also examine the remaining tables for prospect links or useful history.
5. Determine whether phone/email/name fields represent a business, person,
   internal operator or uncertain data. Names alone do not establish meaning.
6. Map actual explicit links, stable shared identifiers, orphaned records,
   duplicate records and contradictory values. Identify prospects present in
   lead sources but absent from RHIE_Companies using bounded complete projections
   of reviewed identity fields, where safe and permitted.
7. Classify each table as an independent prospect source, related evidence,
   operational configuration, or unresolved. Give a reason and coverage impact
   for every classification. Do not repeat blanket exclusions from the old plan.

Deliverables: current table inventory; field/relationship map; source-access
gaps; a coverage matrix including every discovered table; representative
non-Companies test cases recorded privately where necessary.

Checkpoint: we can explain exactly where prospects live, which tables hold
connected information, and which identities remain uncertain. No implementation
or deployment is part of Phase 1. Ask only specific unresolved business-meaning
questions that the available evidence cannot answer.

### Phase 2 — define cross-table identity and matching before coding

1. Define the reviewed allowlist of prospect sources and related-evidence
   tables using Phase 1 findings. Record exact table/field IDs, semantics,
   archive/suppression states and permitted CRM destinations.
2. Define how a prospect outside RHIE_Companies can become a selectable source
   record without creating or modifying a Baserow company row.
3. Separate company, contact and workflow identities. Define which explicit
   relationships can attach production/outreach/appointment context and which
   apparent links require human review. Missing links stay missing.
4. Specify collection of all name candidates across configured sources before
   phone/city verification. Duplicates across tables must be reviewed or resolved
   by a documented explicit identity relationship, not source-table preference.
5. Define source authority per field. Conflicting records must not become a
   silently blended company. Preserve each value's origin and missing state.
6. Define limited contact-email lookup: candidate discovery and verified related
   contact context only. It must not overwrite the Cal.com contact or authorize
   an automatic company match on email alone.
7. Specify complete-scan, stale-cache, access-denial, source-outage, no-match,
   ambiguity and explicit-selection behavior. Decide which missing source blocks
   automatic selection versus only makes optional history incomplete.
8. Design additive storage/constraints/RLS, table-qualified candidate references,
   job inputs, audit provenance, source revisions and a safe activation gate.
   Include compatibility for old jobs and existing single-table links.

Deliverables: source contract, exact field map, decision table, data-model and
rollout design, acceptance cases tied to real discovered table roles.

Checkpoint: the contract covers a prospect absent from RHIE_Companies, the same
prospect represented in multiple tables, uncertain company phones and competing
companies. Any decisions needing Rommel's clarification are resolved before the
dependent implementation. No source switch, merge or new matching shortcut.

### Phase 3 — implement compatible storage and read-only source adapters

1. Implement additive support for multiple table bindings and table-qualified
   record references without rewriting existing company/client identities.
2. Add reviewed per-table adapters and normalized typed projections. Validate
   actual schemas, database binding, field meaning, value shapes and archive state.
3. Support complete bounded pagination and related-record reads. Enforce request,
   byte, row, concurrency and elapsed-time budgets appropriate to each source.
4. Scope caches and in-flight deduplication to organization, instance, database,
   table set, schema/mapping/policy versions and credential identity.
5. Preserve existing link compatibility and correction ownership. Define how
   schema installation remains compatible with the old app before activation.
6. Add narrow SQL functions, privileges and audit metadata; no broad browser
   access to source configuration, raw booking answers or credentials.

Deliverables: reviewed migration and verification SQL, adapters, compatibility
notes and focused schema/adapter tests. New coverage remains disabled online.

Checkpoint: local SQL and adapter tests prove source identities cannot collide,
credentials cannot reach an unexpected host, and the migration leaves existing
links/history intact. Do not apply schema or activate coverage during this phase.

### Phase 4 — extend automatic booking enrichment

1. Carry company-specific evidence and versioned source-set policy through the
   accepted booking, durable job input, recovery and retry path.
2. Collect complete candidate evidence across all configured prospect sources
   before selecting. A positive match in the first table must not hide a conflict
   in another required table.
3. Apply the agreed name/business-phone/city rules. Keep accepted bookings intact
   when evidence is missing, a source fails or matching requires review.
4. Revalidate the exact selected source record and decisive identifiers before
   publishing. Retain revision, lease, idempotency and stale-work protections.
5. Retrieve explicitly connected history and publish only reviewed mapped facts,
   with field/source provenance. Queue supported sourced profiles separately.
6. Bound work across worker invocations if necessary. Avoid multiplying a minute
   job into an uncontrolled full-database scan for every booking. Keep existing
   Daily/email schedules unchanged and retain the original enrichment cutoff.

Deliverables: shared resolver, updated workers/recovery, sanitized audit/health
outcomes and focused end-to-end local SQL cases.

Checkpoint: a booking for a fixture prospect present only in Solar/Roofing/HVAC
or another approved source can resolve safely without a RHIE_Companies row.
Duplicate delivery, cross-table conflict and unavailable-source cases are tested.

### Phase 5 — align one Refresh and company review with the new sources

1. Keep one primary **Refresh** button. Unlinked lookup uses the same source set
   and matching contract as the automatic worker; linked lookup keeps the exact
   saved source record and associated evidence.
2. Show reviewed candidates with table/source, company name, business phone and
   location. Distinguish related information from independent competing candidates.
3. Preserve explicit selection and replacement confirmation. Recheck permissions,
   source state and revisions on the server, not only in browser controls.
4. Show where facts and history came from, without exposing API/SQL implementation
   details that do not help the user make a decision. Clearly disclose missing,
   conflicting, stale or unavailable data and partial refresh results.
5. Preserve overrides and intentional blanks. Keep profile source links, retrieval
   dates, automatic bounded status checks, mobile layout and read-only views.

Deliverables: updated actions/UI, source-aware review and focused component tests.

Checkpoint: a user can find and refresh an approved non-Companies prospect using
one action, understand ambiguity and keep corrections. No extra competing refresh
buttons or automatic company replacement are introduced.

### Phase 6 — validate coverage and regressions

1. Map each acceptance case to actual test evidence and flag cases that depend
   on unavailable source data. Do not count a planned case as a passing test.
2. Test each approved source alone, including prospects absent from table 847;
   all-source no-match; missing business phone; same name across sources; identical
   row IDs in different tables; shared phones/cities; conflicting identifiers;
   orphaned links; and email shared by unrelated companies/contacts.
3. Test stale/incomplete pagination, permission failures, schema drift, outages,
   rate limits, bounded retries, duplicate webhooks, reschedules, cancellation,
   publication races and multiple-table worker execution budgets.
4. Run SQL/RLS/access tests for anonymous, read-only, suspended, foreign-org and
   authorized actors, plus all protected-record mutation paths. Verify audit
   provenance and preserve exact table-qualified source identity.
5. Test ordinary linked Refresh, explicit replacement, manual corrections/blanks,
   successful/unavailable profiles, status polling, keyboard/mobile and one button.
6. Run appropriate broader local regressions, typecheck, lint and production build.
   Isolate local tests from live credentials and external writes. Retain failures
   and fix causes rather than weakening validation.

Deliverables: acceptance traceability, automated/SQL/browser results, build gates
and pre-release preservation comparison.

Checkpoint: required implementation checks pass; deferred or fixture-only cases
are explicit. Phase 7 is not marked complete from local tests alone.

### Phase 7 — release gradually and verify actual processing

1. Refresh protected-history, source/settings and schedule snapshots. Prepare
   migration, configuration, pause/rollback and cleanup steps before release.
2. Install compatible additive schema with new coverage inactive. Verify current
   behavior remains supported, then deploy compatible code to controlled Preview.
   Preview must not claim shared production jobs or publish to real client records;
   use a verified isolated QA scope if the database is shared.
3. Perform controlled Preview checks, then the reviewed Production release.
   Confirm exact deployment, normal sign-in and authenticated/unsigned boundaries
   before activating additional sources for the intended organization.
4. Run labeled tests using existing read-only Baserow records and controlled
   attendee addresses. Include actual prospects outside RHIE_Companies from each
   approved independent source where suitable data exists. Never send bookings
   to real prospects or modify source rows to manufacture a scenario.
5. Observe real scheduled work and actual imported data, one Refresh, explicit
   review, corrections, profile provenance, reschedule and cancellation. Verify
   shared-source/outage edge cases live only where safe; otherwise state the scope.
6. Cancel test bookings, retire QA rooms, remove temporary event/hooks, suspend
   temporary access and archive only fresh labeled QA records with history retained.
   Confirm no unfinished QA work remains.
7. Compare all four protected clients and scoped history before/after. Verify
   source binding/cutoff, worker health, unchanged unrelated schedules/settings
   and no Baserow writes. Pause the expansion if correctness cannot be established;
   do not roll back by deleting historical data or bypassing leases.

Deliverables: exact deployment/activation evidence, actual queued-work outcomes,
per-source live coverage matrix, cleanup receipts and preservation comparison.

Checkpoint: delivered scope is operational and verified, with no unresolved
incorrect association. Any operator-only SQL/auth step is prepared concretely
and requested only when this session cannot perform it through available access.

### Phase 8 — correct the final report and operating handoff

1. Replace the held email with a short accurate report explaining staging-only
   scope, every supported prospect source, connected history, matching/review,
   one Refresh, profiles, permissions, preservation and live test results.
2. List any tables still uninspected, excluded with reasons, unsupported or
   awaiting reliable business identifiers. Do not say "any record anywhere" if
   the implementation covers only an explicit subset.
3. Preserve the earlier single-table evidence as historical and identify this
   expansion separately. Keep fixture-only, unavailable and failed scenarios honest.
4. Update operational source configuration, monitoring and recovery instructions.
   Report which source mappings/credentials are needed without exposing values.
5. Save the email for Rommel to review/send. Horace's final approval remains
   pending; do not send messages or claim approval on his behalf.

Deliverables: final status email, coverage/test matrix and current operating notes.

Checkpoint: the report describes what the deployed system actually covers and
what happens when a prospect exists only outside RHIE_Companies.

## First implementation step

Phases 1–8 are authorized. Local preparation and verification are recorded in the status file above. The next dependent work is the operator migration and controlled release; SQL Editor actions are deferred at Rommel's request. Keep the existing production behavior until that sequence is completed. No Baserow writes, protected-record changes or database switch are authorized.
