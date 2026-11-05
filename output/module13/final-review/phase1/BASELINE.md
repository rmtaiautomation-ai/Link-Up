# Module 13 final review - Phase 1 baseline

Prepared November 5, 2026, Asia/Manila. Phase 1 is complete. This records the
existing system; the revised matching rules have not been implemented.

## Source purpose and boundaries

Rommel confirmed that database **263**, named **staging**, is intentional while
testing and that Horace is aware. Workspace **158** is from the owner-provided
workspace URL. Company research uses **RHIE_Companies, table 847**, at
`https://baserow-robotshelper.freeddns.org`.

The Robots Helper URL is hosted in Vercel's Production environment. That hosting
label does not make the connected Baserow staging database the confirmed future
authoritative live-prospect source. No source switch is included in this work.
Any later switch requires an approved source discovery, mapping and rollout.

The configured source is `7751bfc4-08b0-4516-b0cd-a72729b77215`, mapping version
1. Its source ID, schema binding, revision, original rollout cutoff, enabled
flags and protected-client list are captured in [baseline.json](baseline.json).
The worker and profile flags are enabled. No settings were changed.

## Current operating evidence

The capture ran at approximately **21:19 Manila on November 5**. Exact start,
finish and provider timestamps are in the JSON evidence.

| Check | Recorded result | Evidence scope |
|---|---|---|
| Baserow company field metadata | GET succeeded | Actual table 847 metadata; no source edit. |
| Baserow company rows | GET succeeded; API reported 952 rows | One bounded page read; source row values were discarded. Count is a point-in-time observation. |
| Schedule | Active, every minute; last recorded SQL run succeeded | Read-only schedule inspection. |
| Enrichment worker | Latest recorded HTTP 200, idle, claimed 0 | Actual scheduled response, not new enrichment acceptance. |
| Profile worker | Latest recorded HTTP 200, idle, claimed 0 | Actual scheduled response, not a new successful profile request. |
| Single Refresh | Earlier November 5 live acceptance passed 16 scoped checks | Historical functional evidence, including two actual scheduled profile requests. No new Refresh action was triggered in Phase 1. |
| Application release reference | `9717ed81ac6bfe2c57b3fd081c1f9b1f47c3496e` | Existing isolated checkout and recorded deployment. Its application-code change is `d92f9dd97606fa6d9c4f7f522f6e7817f9491191`. No new deployment was requested. |

Single Refresh evidence remains at
`output/module13/single-refresh/production-acceptance.json`. This phase does not
claim a fresh authenticated browser test or a new end-to-end vendor booking.

## Existing booking event and answer storage

Only the previously approved contractor event was inspected: Cal.com event
**7287892**, slug `the-contractor-booking-engine`. Other events are not covered.

| Answer | Current requirement | Current handling |
|---|---|---|
| Company name | Required | Separate company name from the accepted booking. |
| Company phone number | Optional | `companyPhone`; business identifier, never automatically filled from the attendee's phone. |
| Company email address | Optional | `companyEmail`; separate from attendee email. |
| Company city | Absent | Must be introduced in Phase 3 before city can verify a booking. |

Company-specific answers are saved in
`crm_baserow_booking_answers.details.companyPhone/companyEmail` and copied into
`crm_baserow_booking_intents.company_phone/company_email` for enrichment work.
The company-email answer does not replace `clients.email` and does not
automatically populate the displayed Company Email field.

The existing parser flags an invalid optional identifier collectively and clears
both parsed identifiers. Independent field validation is a planned change: an
unusable optional email must not erase a usable company phone or city.

## Current matching and profile behavior

- A unique exact normalized company name currently links without a phone check,
  even when supplied identifiers conflict. This was the original Rule A and must
  change under the revised contract.
- Duplicate exact names can use company phone, followed by a trusted company
  email when available. The real adapter supplies no trusted company-email
  candidates, so unresolved actual duplicates go to review.
- The complete company matching snapshot currently carries name, phone,
  country and archive state. City and state are imported for display but are not
  part of that matching snapshot.
- Manual candidate previews currently show name, phone and country; city/state
  support is a Phase 5 change.
- Ordinary Refresh reads the exact saved row; missing links currently use
  name-only automatic resolution. Revised verification must cover both new
  booking matches and missing-link resolution from Refresh.
- Profiles use useful prepared company research or permitted public company
  website/About Us extracts, retain source URLs and retrieval dates, and keep
  saved text/corrections when a new attempt fails. These safeguards remain.

## Reviewed company fields

| Baserow field | ID / type | Baseline meaning |
|---|---|---|
| Company Name | 8153 / text | Primary company identity input. |
| Phone | 8163 / phone_number | Reviewed company phone source. |
| City | 8159 / text | Available for future supporting checks. |
| State | 8158 / text | Available location context. |
| Country | 8238 / single_select | Available company-country context. |
| Email | 8162 / email | Mixed contact/research email; excluded from verified company-email matching. |
| Separate Company Email | Not present | A Baserow administrator must supply a reviewed, verified field before mapping it. |

Phone Check (8489) is an additional text field; it is not substituted for the
reviewed Phone field. The complete observed metadata is saved in baseline.json.
Token write permissions were not probed. All Baserow operations here were GETs;
the operator's earlier Read-only permission confirmation remains the evidence
for token permissions.

## Protected records and history

| Protected client ID | Pipeline stage | Direct meetings | Activities |
|---|---|---:|---:|
| `b8ce4ea8-88d2-4d6f-8d32-79897173b6b1` | new_booking | 1 | 0 |
| `09bcb6e0-dda7-474d-a7d0-f126b4c7f3f1` | new_booking | 0 | 0 |
| `1f6dfb31-34d8-46f1-b8d4-6ef845dbfbee` | new_booking | 1 | 0 |
| `67091df4-097a-4dff-96cb-7074291ae0a8` | meeting_scheduled | 0 | 3 |

All four remain active and protected from enrichment. Ivan's existing
`meeting_scheduled` stage remains manual and unchanged.

Full-row SHA-256 fingerprints cover **14 explicitly listed tables**: the four
clients, their two meetings, three activity rows, twelve client/meeting-related
notifications, notes, follow-ups, company links, booking aliases, Daily rooms,
booking email jobs, participants, call signals and Baserow booking answers and
intents. The remaining listed collections have zero matching rows. Raw contact
data, note text and history bodies are not saved in the new evidence.

Whole-client, meeting and activity hashes also match the saved pre-test snapshot
from the earlier November 5 single-Refresh acceptance. Other tables have a fresh
baseline only; no exhaustive discovery of every possible indirect relationship
is claimed.

Use [protected-record-fingerprints.json](protected-record-fingerprints.json) for
later comparisons. An end-of-phase read-only comparison is saved in
[preservation-verification.json](preservation-verification.json).

## Scope and next step

Application code, migrations, source/booking configuration and records were not
modified. Evidence and planning documents are the only new local artifacts.
Phase 2 defines the future contract; Phase 3 is not started.
