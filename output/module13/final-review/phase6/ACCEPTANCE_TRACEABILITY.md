# Phase 6 acceptance traceability

Each row refers to the recorded local tests or read-only snapshot; this is not a claim that every case was forced against live vendors. Phase 7 hosted acceptance is still pending.

| Case | Scenario | Recorded scope | Evidence |
|---|---|---|---|
| M01 | Unique normalized name and matching international business phone; city absent | covered in recorded scope | baserow-phone-city-policy.test.ts — M01: Unique normalized name and matching international business phone; city absent |
| M02 | Unique name without business phone | covered in recorded scope | baserow-phone-city-policy.test.ts — M02: Unique name without business phone |
| M03 | Unique name with a conflicting business phone | covered in recorded scope | baserow-phone-city-policy.test.ts — M03: Unique name with a conflicting business phone |
| M04 | Unique name whose source business phone is blank | covered in recorded scope | baserow-phone-city-policy.test.ts — M04: Unique name whose source business phone is blank |
| M05 | Same phone formatting differs only by punctuation | covered in recorded scope | baserow-phone-city-policy.test.ts — M05: Same phone formatting differs only by punctuation |
| M06 | National US business phone with explicit company country | covered in recorded scope | baserow-phone-city-policy.test.ts — M06: National US business phone with explicit company country |
| M07 | National business phone without reliable company country | covered in recorded scope | baserow-phone-city-policy.test.ts — M07: National business phone without reliable company country |
| M08 | Duplicate exact names; business phone identifies one candidate | covered in recorded scope | baserow-phone-city-policy.test.ts — M08: Duplicate exact names; business phone identifies one candidate |
| M09 | Duplicate names and shared phone; supplied city safely distinguishes one | covered in recorded scope | baserow-phone-city-policy.test.ts — M09: Duplicate names and shared phone; supplied city safely distinguishes one |
| M10 | Duplicate names and shared phone; city absent | covered in recorded scope | baserow-phone-city-policy.test.ts — M10: Duplicate names and shared phone; city absent |
| M11 | Duplicate names and shared phone; both cities equal | covered in recorded scope | baserow-phone-city-policy.test.ts — M11: Duplicate names and shared phone; both cities equal |
| M12 | A competing phone-matched candidate has missing city | covered in recorded scope | baserow-phone-city-policy.test.ts — M12: A competing phone-matched candidate has missing city |
| M13 | Name and phone agree but supplied city conflicts | covered in recorded scope | baserow-phone-city-policy.test.ts — M13: Name and phone agree but supplied city conflicts |
| M14 | Name and city agree but phone is absent | covered in recorded scope | baserow-phone-city-policy.test.ts — M14: Name and city agree but phone is absent |
| M15 | Name and city agree but phone belongs to neither candidate | covered in recorded scope | baserow-phone-city-policy.test.ts — M15: Name and city agree but phone belongs to neither candidate |
| M16 | Shared city and phone; explicit state distinguishes one candidate | covered in recorded scope | baserow-phone-city-policy.test.ts — M16: Shared city and phone; explicit state distinguishes one candidate |
| M17 | Shared city and phone; competing candidate state is unknown | covered in recorded scope | baserow-phone-city-policy.test.ts — M17: Shared city and phone; competing candidate state is unknown |
| M18 | Exact name absent; phone appears on unrelated company | covered in recorded scope | baserow-phone-city-policy.test.ts — M18: Exact name absent; phone appears on unrelated company |
| M19 | Similar company names are suggestions only | covered in recorded scope | baserow-phone-city-policy.test.ts — M19: Similar company names are suggestions only |
| M20 | Archived exact-name identity conflict | covered in recorded scope | baserow-phone-city-policy.test.ts — M20: Archived exact-name identity conflict |
| M21 | Blank optional email does not prevent an otherwise verified match | covered in recorded scope | baserow-phone-city-policy.test.ts — M21: Blank optional email does not prevent an otherwise verified match |
| M22 | Invalid optional email retains valid primary identifiers | covered in recorded scope | baserow-phone-city-policy.test.ts — M22: Invalid optional email retains valid primary identifiers |
| M23 | Mixed Baserow research email is never a company verification key | covered in recorded scope | baserow-phone-city-policy.test.ts — M23: Mixed Baserow research email is never a company verification key |
| M24 | Personal attendee phone is present but company phone is absent | covered in recorded scope | baserow-phone-city-policy.test.ts — M24: Personal attendee phone is present but company phone is absent |
| M25 | Source country contradicts explicit company-country evidence | covered in recorded scope | baserow-phone-city-policy.test.ts — M25: Source country contradicts explicit company-country evidence |
| M26 | No company candidates in a complete current snapshot | covered in recorded scope | baserow-phone-city-policy.test.ts — M26: No company candidates in a complete current snapshot |
| M27 | Stale source snapshot | covered in recorded scope | baserow-phone-city-release.test.ts — strict policy retains the stale snapshot safety gate |
| M28 | Incomplete paginated source snapshot | covered in recorded scope | baserow-phone-city-release.test.ts — strict policy retains the incomplete snapshot safety gate |
| M29 | Wrong organization or source binding | covered in recorded scope | baserow-phone-city-release.test.ts — strict policy retains the foreign snapshot safety gate |
| M30 | Source unavailable or rate-limited | covered in recorded scope | baserow-booking-identifiers.test.ts — new-policy rate_limit/unavailable source failure schedules bounded retry without undoing booking |
| B01 | Company-specific answers remain separate from attendee identity | covered in recorded scope | baserow-booking-identifiers.test.ts — real signed handler stores company answers atomically, excludes attendee fields, and replay is idempotent |
| B02 | Optional city/phone/email all omitted | covered in recorded scope | baserow-booking-identifiers.test.ts — omitted company phone leaves a real accepted booking for review without importing a unique name |
| B03 | Reschedule omits one optional company answer | covered in recorded scope | baserow-booking-identifiers.test.ts — reschedule retains absent answers, newer answers replace them, stale events cannot overwrite |
| B04 | Older or duplicate signed webhook replays | covered in recorded scope | baserow-booking-identifiers.test.ts — same-timestamp identifier conflict / real signed handler replay / reschedule ordering |
| B05 | Conflicting aliases for the business-phone answer | covered in recorded scope | baserow-booking-identifiers.test.ts — conflicting phone aliases preserve the booking and stop before provider access |
| B06 | Invalid optional email supplied with valid phone/city | covered in recorded scope | baserow-booking-identifiers.test.ts — phone/city answers and independent email issue survive capture, lease and reschedule |
| R01 | Linked company Refresh uses exact saved row even when old booking lacks phone | covered in recorded scope | baserow-crm-actions.test.ts — refresh ignores a supplied row ID and uses only the saved source identity / exact linked row |
| R02 | Unlinked Refresh has name but no business phone | covered in recorded scope | baserow-crm-actions.test.ts — unlinked Refresh cannot automatically import a unique name without a business phone |
| R03 | Unlinked Refresh has valid company verification evidence | covered in recorded scope | baserow-crm-actions.test.ts — Refresh uses phone and city together and rechecks decisive values before import |
| R04 | Explicit manual candidate selection after reviewing name/phone/location | covered in recorded scope | baserow-crm-controls.test.ts — verified Refresh reservation records company evidence and audits the original actor / explicit replacement |
| R05 | Unauthorized or cross-organization caller | covered in recorded scope | baserow-crm-actions.test.ts; baserow-crm-controls.test.ts — client-specific denial before provider creation / foreign and suspended actors |
| R06 | Protected historical client targeted by any mutation path | covered in recorded scope | baserow-crm-controls.test.ts — protect during retrieval prevents publishing / private answer-reader protection |
| R07 | New profile request completes through scheduled worker | covered local only | baserow-crm-ui.test.tsx; browser/browser-component-check.json — automatic pending-profile checks and one Refresh; mocked actions only, actual scheduled new-policy acceptance remains Phase 7 |
| R08 | Selected row name/phone/decisive city changes between snapshot and fetch | covered in recorded scope | baserow-crm-actions.test.ts; baserow-booking-identifiers.test.ts — source-row phone change / decisive city change stops stale publication |
| P01 | Manual correction including intentional blank survives source/profile refresh | covered in recorded scope | baserow-crm-controls.test.ts; baserow-crm-ui.test.tsx — corrections and explicit blanks retained; clearing restores source |
| P02 | Protected historical clients and linked history compared before/after | covered in recorded scope | preservation-verification.json — 14 protected table fingerprints equal Phase 1 before release; post-release comparison still Phase 7 |
| P03 | Website unavailable or restricted | covered in recorded scope | baserow-profile-worker.test.ts; baserow-crm-ui.test.tsx — safe profile failure retains last-good information |
| P04 | Profile provenance rendered | covered in recorded scope | baserow-profile-summary.test.ts; baserow-crm-ui.test.tsx — source extracts, source links, retrieval dates, missing/unsafe text handling |
| P05 | Source database and schedules compared before/after | covered in recorded scope | ../phase7/baseline.json; preservation-verification.json — source binding/cutoff and current schedules inspected before release; post-release comparison still Phase 7 |
| E01 | Dedicated verified Company Email source field absent | covered in recorded scope | ../phase7/baseline.json; baserow-client.test.ts — no dedicated verified source email; mixed research field excluded and GET-only adapter |
| E02 | Future owner-added field is inspected and explicitly mapped | deferred owner field | owner dependency — No verified Company Email source field exists. Field verification and explicit mapping deferred. |
| E03 | Future verified source email conflicts with reliable primary identifiers | deferred owner field | owner dependency — Future verified-email conflict handling depends on the absent owner-provided field. Not implemented or claimed passed. |
