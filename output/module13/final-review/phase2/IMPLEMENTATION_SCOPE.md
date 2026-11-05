# Module 13 final review - implementation scope

November 5, 2026, Asia/Manila. Planning only. No listed application file or
database function is changed by Phases 1 and 2.

## Phase 3: optional company location and separate answers

| Area | Existing location | Required later work |
|---|---|---|
| Approved booking form | Cal.com event 7287892 | Add optional Company City; clarify business-phone wording; retain optional phone/email. Do not apply to unrelated events. |
| Answer parsing | `lib/calcom/company.ts` | Parse company city and any explicit company-location context; separate field errors so optional email cannot clear valid phone/location. |
| Signed booking ingestion | `app/api/webhooks/calcom/route.ts` | Forward only validated company-specific answers through existing wrappers. Preserve contact identity and signature checks. |
| Durable storage | New additive migration after `20261030000300` | Extend booking-answer validation and intent storage compatibly; retain legacy answers, revisions, replay and reschedule guards. |
| Recovery/job input | Capture, enqueue and current-job SQL functions | Include location and policy inputs in durable recovery and fingerprints; do not bypass strict JSON schemas or repurpose attendee fields. |

Phase 3 should prepare compatible capture without enabling stricter matching
before the worker and manual action are ready. Apply compatible storage before
code begins sending new keys. Existing events, webhook IDs, schedules, source
cutoff and credentials remain configured.

## Phase 4: shared verification policy

- `lib/baserow/matching.ts`: replace unique-name automatic selection for new
  matches with the documented name/phone/location contract. Add deterministic
  location handling and explicit review reasons.
- `lib/baserow/client.ts`: include reviewed City 8159 and State 8158 in complete
  candidate snapshots. Retain completeness, freshness, country and archive
  safeguards and the fixed reviewed provider boundary.
- `lib/baserow/worker.ts`: accept compatible location/policy job input, call the
  shared matcher, and recheck decisive values against the selected source row.
- Additive SQL: permit and validate a phone/city method and policy metadata as
  needed. Keep legacy `unique_name`, `company_phone`, `company_email` and `manual`
  history readable and refreshable. Do not rewrite historical method values.
- Keep source mapping versions and matching policy versions explicit; any later
  source-field change requires an inspected mapping/schema binding. Do not
  blindly modify a schema hash to silence a validation failure.

## Phase 5: single Refresh, review and optional email

- `lib/baserow/actions.ts`: use validated company-phone/location evidence and the
  shared policy for missing links; retain exact-row Refresh for linked records.
- `lib/baserow/display.ts` and
  `components/clients/CompanyResearchPanel.tsx`: add location context to bounded
  review candidates and show missing/conflicting verification clearly, retaining
  one primary Refresh button, confirmation and automatic profile monitoring.
- Validate company-specific manual input where booking evidence is unavailable;
  never let a hidden name-only action bypass the stricter policy.
- Future verified source email affects reviewed schema, adapter, import SQL,
  model/display and tests. It is a separately mapped optional field once the
  owner supplies it. Keep `crm_baserow_booking_answers.details.companyEmail`,
  `crm_baserow_booking_intents.company_email`, contact `clients.email` and mixed
  imported research email distinct.

## Phases 6 and 7: verification

Start from [acceptance-cases.json](acceptance-cases.json). Update the existing
matching, adapter, worker, booking-answer, SQL authorization, action/UI and
connected-browser fixtures. The current unit test that explicitly accepts a
unique name despite conflicting phone/email is expected to change; historical
old-policy evidence is retained rather than relabeled.

Use disposable fixtures for conflicting/duplicate scenarios. Use only approved
labeled clients and operator-controlled booking addresses for live testing.
Baserow remains GET-only. Where actual source data cannot exercise a scenario,
report fixture coverage and the remaining live limitation separately.

Compare Phase 1 protected fingerprints and source configuration before and after
controlled work. Do not modify the four historical clients to create test cases.
Run the appropriate type, lint and build checks after implementation changes.

## Phase 8: short report

Answer Horace's four points directly: intentional staging source, exact separate
company-email storage and optional field status, sourced profiles, and actual
operational/Refresh results. Distinguish verified changes, source-owner work and
test limitations. Do not change the old final completion report to claim this
planned policy is already delivered.

## Completion gates

Phase 1: current source/form/health recorded; protected history fingerprinted.
Phase 2: deterministic selection, missing-phone behavior, optional email,
manual exceptions, preservation boundaries and acceptance cases documented.

Phases 3-8 remain not started. No deployment, migration, new form field, source
switch, account/permission change or scheduler modification occurred here.
