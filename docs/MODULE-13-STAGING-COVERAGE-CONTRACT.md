# Module 13 staging coverage — implementation contract

Date: November 6, 2026, Asia/Manila. Status: deployed and activated; controlled final acceptance/cleanup passed. Code `7342f20` includes the tested booking/profile claim-isolation repair. Horace approval is pending.

## User direction

Search within **one database: staging (263), workspace 158**. Walk populated
prospect tables one at a time, collect the relevant company/contact/research
details, and present them through the existing single **Refresh** action.
Skip empty tables and blank placeholder records. No database switch or Baserow
writes are authorized. The original four protected clients remain protected.

Rommel confirmed on November 6 that the lead masters' **Field 1 is the company
name**, while their phone may be personal or business. He subsequently confirmed
that Horace's company/business-phone matching instructions should be followed.

The practical rule is simple:

1. Look for the requested company in the populated prospect tables, sequentially.
2. Collect all matching candidates before choosing, so another table's conflicting
   record is not hidden by the first result.
3. Auto-link only when the existing company-name/business-phone/city rules prove
   the match. Unknown phone type does not become verified company evidence.
4. Otherwise show the candidate(s) for explicit selection. Import the available
   phone, contact names, email, website and source context after selection.
5. Refresh the same saved source record next time. Preserve manual corrections,
   intentional blanks, Cal.com attendee details and meeting history.

**A phone is matching evidence, not a database primary key.** Scraped phones are
retained in `imported_extra.sourceContact.phone`, shown prominently as **Source
phone number**, and also shown with research contacts. They are not discarded
because their personal/business type is unknown. Company-phone fields are not
silently filled from an unverified personal/contact number.

## Current table coverage

The fresh read-only inventory found **22 token-visible staging tables**, including
a new System Metrics Daily table absent from the October inventory. Visibility
of tables the token cannot access is not claimed. Counts are observations, not
fixed production limits. Inventory: `output/module13/staging-coverage/phase1/inventory.json`.

| Table | Observed rows | Treatment in this release |
|---|---:|---|
| 840 Video Production Queue (Staging) | 0 | Excluded as requested: empty. No independent lookup or production-context import. |
| 841 Solar Leads Master (Staging) | 8 | Populated company source. Eight named prospects were absent from RHIE_Companies at inspection. Name lookup and explicit selection; scraped contact details retained. |
| 842 Roofing Leads Master (Staging) | 1 | Blank placeholder: no company name or contact details. Inactive. |
| 843 Companies (Staging) | 1 | Call-agent configuration; blank primary name, Twilio/agent/calendar settings. Not a prospect directory. Do not treat its operational numbers as prospect company phones. |
| 844 Appointments (Staging) | 1 | Operational/homeowner appointment fields; no usable named prospect or explicit RHIE company relationship established. Not an independent company source. |
| 845 HVAC Leads Master (Staging) | 1 | Blank placeholder: no company name or contact details. Inactive. |
| 846 Call State (Staging) | 1 | Caller/qualification state, not a company identity source. No invented company link. |
| 847 RHIE_Companies | 1,002 | Existing populated company source; approved business-phone matching and existing linked research retained. |
| 848 RHIE_Services | 6 | Related service information only through the company's explicit Recommended Service link. A shared service never identifies or merges companies. |
| 849 RHIE_Activities | 1,367 | Existing explicitly company-linked research activity. |
| 850 RHIE_Outreach | 411 | Existing explicitly company-linked outreach and send metadata; no new sending. |
| 851 RHIE_AI_Opportunities | 2 | Company-linked opportunities, labeled as research context rather than company biography. Orphan/unlinked records remain unattached. |
| 852 Contacts | 483 | Existing company-linked research contacts. Exact normalized contact email can discover possible associated companies for manual review; orphan contacts do not invent company links. |
| 853 RHIE_Location_Queue | 9 | Research search locations/queue state, not a directory of identified companies. |
| 854 RHIE_Reply_Events | 553 | Explicitly company-linked reply subject, intent, processing status and date. Full reply bodies, forwarding metadata and provider credentials are excluded. |
| 855 Ava v2 Call State — STAGING | 75 | Homeowner/call/booking/SMS workflow state; no established company-source relationship. No automatic association by a scraped phone. |
| 856 Ava v2 HVAC Call State — STAGING | 16 | Same operational boundary as 855. |
| 857 Ava v2 Roofing Call State — STAGING | 10 | Same operational boundary as 855. |
| 858 Ava v2 Plumbing Call State — STAGING | 15 | Same operational boundary as 855. |
| 859 Ava v2 Remodeling Call State — STAGING | 12 | Same operational boundary as 855. |
| 860 Sender Control | 1 | Sending configuration/limits/alerts, not prospect data. |
| 861 System Metrics Daily | 6 | Aggregate operational metrics, not prospect identity. |

This covers **populated prospect tables and proven related research**, not every
operational row as an interchangeable company record. If empty tables later gain
usable data, review their mapping and activate them separately; the current
release does not silently add new source types.

## Reviewed fields and authority

| Source | Company fields | Separate research/contact fields |
|---|---|---|
| Solar 841 | Company name 8033; website 8039; category 8041 | First/last 8034/8035; title 8036; email 8037; phone 8038; city_tab 8042 is a source location label, not an asserted verified company city. |
| RHIE_Companies 847 | Existing reviewed name 8153, business phone 8163, city/state/country 8159/8158/8238, website/domain 8164/8154, and existing source field map | Mixed Email 8162 remains research/contact information. Owner names remain separate from linked contact names. |
| Contacts 852 | No independent company identity | Direct Email 8252 and explicit company link 8258; existing research-contact fields and suppression flags. |
| Services 848 | No independent company identity | 8196 name, 8197 description, 8198 category, reached only through 847.Recommended Service 8242. |
| Opportunities 851 | No independent company identity | 8222 title, 8223 research notes, 8227 updated date; exact Company link 8228 must contain the selected company. |
| Replies 854 | No independent company identity | 8307 subject, 8285 intent, 8287 processing status, 8309 date; exact Matched Company link 8319 must contain the selected company. |

Contact-email discovery never verifies company identity, overwrites the attendee,
or merges histories. Multiple associated companies remain separate candidates.
The optional company-email booking answer stays private and separate as before.
No verified Company Email source field is created or assumed.

## Storage and compatibility

- The source remains the same org/instance/database binding anchored at table 847.
  An additive `coverage_version` defaults to **1**, leaving the old app behavior
  active until a compatible release is verified and version 2 is activated.
- Profiles acquire `source_table_id`, default 847 for existing rows. Their unique
  source reference becomes `(org, source, table, row)`. Original row IDs and
  profile/client IDs are retained. Same row numbers in different tables are not
  interchangeable.
- Jobs are stamped with the source coverage version at insertion. Source revision,
  lease, booking revision, access and protected-client checks remain enforced.
- Review candidates retain `{tableId,rowId}` pairs. Existing numeric-only review
  data remains compatible for old work; manual completion clears stale candidates.
- New revision RPC is service-only. Manual publication rechecks the original
  authenticated actor, expected revisions, source table and replacement consent.
- `imported_extra.sourceContact`, `.sourceLocationHint`, `.evidence` and
  `.evidenceTruncated` hold bounded reviewed data, not raw provider payloads.
  Existing field corrections still win, including an empty string.
- Existing 847 profile-cache inputs remain unchanged. Other table identities are
  included in profile input hashes to prevent cross-table cache confusion.

## Operational limits and failure behavior

Required prospect-source scans must finish completely before automatic matching.
Denied, missing, unstable, excessive or malformed responses are not treated as
empty tables or successful no-matches. The accepted booking remains saved.

Requests are GET-only to the reviewed HTTPS origin, with constructed paths,
redirect rejection, exact field/type/relationship validation, current database
binding checks, bounded pages/bytes/time and a shared concurrency gate. Cached
complete projections are short-lived and scoped to org/source/version/credentials.

Optional additional research is limited to 100 entries, with an explicit
truncation indication. Only explicit company relationships attach history.
The existing website reader's public-address/DNS/HTTPS/robots/timeout protections
remain unchanged; unavailable websites do not invent profiles or erase saved text.

The release must be **schema first, compatible app second, verified activation
last**. No changes to Daily/email schedules, Google credentials, billing or the
four protected clients. If a release must be stopped, pause Baserow dispatch;
do not revert to an old app that interprets a Solar row number as an 847 row.

## Release status

Implementation and local verification are being prepared. SQL, deployment,
activation and new hosted end-to-end acceptance are **pending**. Earlier November
5 deployment evidence remains valid for its historical single-company-source
scope; it is not proof that this expansion is deployed.
