# Module 13 — Baserow CRM integration release report

Prepared by Rommel · October 31, 2026 · Asia/Manila.

**Deployed, active and verified in the recorded production test scope.
Phase 9 release and handoff are complete; Primary Admin approval remains pending.**

The integration retrieves Baserow company research when a Cal.com booking arrives
and enriches the existing CRM client. Authorized users can Find in Baserow,
Refresh from Baserow and Refresh Company Profile. Manual corrections are retained.
Baserow remains read-only. Appointment history, pipeline stages, outcomes, notes
and follow-ups remain managed in Robots Helper.

## Delivered and tested

| Area | Recorded result |
| --- | --- |
| Booking identifiers | Optional company phone/email flowed through actual signed Cal.com delivery, private atomic storage and immutable worker input on Preview. Attendee email remains separate. |
| Matching | Normalized company name first; phone then verified company email for ambiguity; conflicting/ambiguous identities require manual review. The actual source Email field is mixed and is excluded from verified company-email matching. |
| Research | The actual reviewed company and explicitly linked contacts/outreach/activity tables are imported with source IDs and synchronization metadata. |
| Company summary | An actual official site produced a 1,438-character sourced summary. The deployed CRM displayed source links and retrieval time. A second refresh reused the cache and preserved manual corrections. No paid AI/model call was used. |
| Reschedule/cancel | Actual Preview vendor UID rotation retained CRM/meeting/team identities, answers and corrections. Cancellation retained research/history and closed the provider room, confirmed GET 404. |
| Protected history | The four Rally/Ivan records and hashes of their meetings, activity and notifications remained unchanged. Ivan's `meeting_scheduled` stage stays manual. |
| Background recovery | Durable jobs retain leases, current-state checks and bounded retries. The production dispatcher/monitoring SQL passed 26 local tests, including unchanged Daily/email jobs; actual production scheduled enrichment/profile processing also passed. |

## Production release results

Runtime release: **8d8ec7c5f5243d80c740d6fc72917a1a5c49a018**.
[Verified production deployment](https://vercel.com/ells-projects-d87f5258/robots-helper/5Drd2tJi7meapGdXLabV6cRybDmK).
Live app: [Robots Helper](https://robots-helper-two.vercel.app).

- **53 distinct release/workflow checks passed**, with 8 new hosted dispatch
  role denials, 7 read-only production postflight checks and 6 monitoring checks
  recorded as separate executions. Counts overlap in scope and are not summed.
- The intended live Cal.com event **7287892** now displays company phone and
  company email as optional. Existing questions/settings were retained. Actual
  public form DOM/visual verification passed without submitting another booking.
- One hidden labeled event in the same authorized account delivered a real signed
  booking to the production webhook and real organization. Its QA team mapping,
  correct recipient, identifiers, CRM import and actual minute-scheduled summary
  passed. The initial import/profile were completed by the timer, without manual
  worker requests after booking. Both scheduled HTTP receipts show 200/claimed 1.
- Actual authenticated production Find, selection, correction, source/profile
  Refresh, provenance display and cache reuse passed. No page errors or backend
  credential values appeared in the checked CRM responses.
- Real reschedule/cancel preserved identity/answers/history. The QA booking was
  cancelled; event/webhook removed; room retired and confirmed absent; temporary
  logins suspended; only the fresh labeled QA client/team were archived with
  history retained. The four protected historical clients remain unchanged.
- Production source and profiles remain active. Rollout begins **October 31, 2026,
  12:26:57 AM Asia/Manila** (2026-10-30T16:26:57.633+00:00). The cutoff is preserved,
  with no bulk historical enrichment. Job **robots-helper-baserow** runs every
  minute and was confirmed operational after cleanup.

[Production execution evidence](../output/module13/phase9/production-workflow.json),
[scheduled processing](../output/module13/phase9/scheduled-processing.json),
[public optional fields](../output/module13/phase9/public-cal-form.json),
[preservation hashes](../output/module13/phase9/historical-preservation.json).

## Actual source map

The owner identified database 263 as **staging**. Use the reviewed source instance
and table IDs; similarly named operational tables are not fallback prospect tables.

| Source table / field IDs | CRM destination / ownership |
| --- | --- |
| RHIE_Companies 847: Company Name 8153; Phone 8163 | Imported company name/phone; distinct from booking contact details. |
| Email 8162 | Research/contact email only; not a verified company matching key. |
| Owner First/Last 8160/8161 | External source owner information when present; no guessed internal team reassignment. |
| City 8159; State 8158; Country 8238 | Imported company location, with client-specific manual corrections preserved. |
| Website 8164; Domain 8154; Industry 8155; Sub-Industry 8156 | Imported business information. |
| AI Summary 8180; AI Notes 8181; AI Personalization 8182 | Prepared source text/research notes when useful. Notes/outreach instructions are not used as unsupported company facts. |
| Contacts 852 via company link 8259/back-link 8258 | Linked research contacts, including suppression flags; never replace the attendee. |
| RHIE_Outreach 850 via 8221/back-link 8220 | Available offer, sequence, route, status and sent metadata. |
| RHIE_Activities 849 via 8208/back-link 8207 | Linked research activity with source IDs/dates. |

[Full discovery and field map](MODULE-13-DISCOVERY-AND-FIELD-MAP.md).
No dedicated About Us field or verified general company-email source was found.
Website fallback selects supported source sentences and retains provenance;
unavailable/restricted websites remain safe failures with saved data preserved.

## Evidence and practical limits

- Latest local feature regression: **1,251 passed / 84 files**, excluding 17
  hosted fixture suites. Subsequent **66 focused tests** overlap that run and
  additionally cover the optional-capture recovery safeguard.
- Preview follow-up: **41 distinct deployed checks**, **4 new hosted role
  denials**, **7 read-only production checks** passed as separate executions.
- Earlier hosted grants: 27 checks; bounded hosted lease/idempotency checks: 9.
  Earlier timer reached both protected Preview workers with HTTP 200/idle/claimed 0;
  that is scheduled delivery, not production queued-work acceptance.
- Local typecheck/lint/build and Vercel Preview build passed. New production
  dispatch SQL: **26 passed** with simulated extension transport. Its earlier
  runner-memory error and corrected SQL variable ambiguity are retained in Phase 9
  evidence; those executions are not passes.

[Preview follow-up](../output/module13/phase8-gaps/RESULTS.md),
[requirement-level matrix](../output/module13/phase8/ACCEPTANCE_MATRIX.md),
[Phase 9 evidence](../output/module13/phase9/RESULTS.md).

Duplicate-name phone matching, forced duplicate delivery, deliberate source outages
and remaining publication races retain their stated fixture/hosted SQL scopes;
not every scenario was forced against live vendors. Historical Module 12
Drive/attachment failures and untested production-team/media scenarios remain
documented. Existing human audio, Drive and Read Aloud confirmations remain
separate evidence. No untested item is marked passed.

## Release and operating handoff

Feature Preview source: `63356e718792ae638f23ffa7ce52f3f12b3f8fec`.
All five feature migrations and the additional production dispatch migration
are applied. The operator saved the nine Production Baserow settings and applied
the matching Vault setup, then activated the new scheduler after runtime checks.
The source/cutoff and actual timer results are recorded above. Final documentation
updates do not change the tested runtime application code.

[Production operations and rollback](MODULE-13-PRODUCTION-OPERATIONS.md) lists the
nine Baserow setting names, Vault names, exact activation/pause scripts, read-only
monitoring and recovery. Credential values and private setup files are excluded
from this report. The rollout uses a captured activation cutoff; no bulk historical
enrichment is planned. Existing Daily/email schedules and billing are preserved.

Primary Admin approval: ____________________  Date: ____________________

Permission to implement/release Module 13 is not final approval of the full
Module 12 production audit or permission to consolidate historical CRM records.
