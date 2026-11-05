# Module 13 final review - Phase 2 matching contract

Prepared November 5, 2026, Asia/Manila. Policy identifier:
**company-name-phone-city-v1**. Phase 2 documentation is complete; the policy is
not yet implemented or deployed. Final Module 13 approval remains Horace's.

## Decision basis

Horace's final recommendation makes company name and company phone the main
verification fields, with city as supporting evidence and company email optional.
Rommel asked for this eight-phase plan, reviewed the stricter missing-phone
behavior, and authorized Phases 1 and 2. We use that latest recommendation for
the planned correction rather than silently retaining the old unique-name rule.

A missing company phone requires manual review for a **new automatic link**.
This is required for automatic verification, not a mandatory booking question:
the booking and meeting still succeed. Existing linked records are not bulk
re-evaluated or unlinked because an older booking omitted phone or city.

## Evidence ownership

| Value | Allowed evidence | Disallowed substitution |
|---|---|---|
| Company name | Accepted company answer or explicitly supplied manual company search | Attendee name, fuzzy similarity or an unrelated prospect. |
| Company phone | Company Phone booking/manual input and reviewed Baserow Phone 8163 | Personal attendee phone, website domain, Phone Check text, phone suffix guessing. |
| Company city | Explicit company-location answer/manual input and Baserow City 8159 | Attendee's home location, timezone, IP address or comparing a source row's city against itself. |
| State/country | Explicit company-location context and reviewed Baserow company fields | Personal contact location or an assumed country code. |
| Optional company email | Separately stored booking answer; future separately verified source field | Attendee email, mixed research Email 8162, or assuming an address is verified because it is syntactically valid. |

Manual company input is attributable to the authorized actor. Source values and
manual CRM display overrides retain their provenance; a correction does not
silently become a new booking answer. Baserow remains read-only.

## Deterministic selection sequence

1. Require the reviewed source binding and a complete, fresh company snapshot.
   An unavailable, incomplete or stale source yields pending/retry behavior;
   it does not establish that no matching company exists.
2. Find exact normalized company-name candidates. A genuine complete search
   with no exact name is Not matched. Fuzzy/substring suggestions may be shown
   for explicit review, but never automatically imported.
3. Retain the existing conservative archived-source safeguard. Do not resurrect
   an archived row, automatically pick a first result, or hide an archived
   identity conflict to manufacture uniqueness.
4. Require a usable, explicitly company-specific phone input. Compare it with
   the name-matched candidates' company phones. Missing/invalid/uncomparable
   input, missing source phones or no matching phone requires review.
5. If exactly one name-and-phone candidate remains, accept it only when supplied
   comparable company location does not conflict. An absent optional city is
   not itself a conflict and does not block this already-unique match.
6. If several name-and-phone candidates remain, use company city to narrow them.
   Use supplied state/country to distinguish otherwise equal locations. Accept
   only one unambiguous candidate supported by those values. A competing
   candidate with missing necessary location cannot be ruled out by omission;
   the result remains review_required.
7. City never rescues an absent or conflicting company phone. A name/city match
   alone and an email-only match are insufficient for automatic linking.
8. A conflicting or still-uncertain identity requires authorized manual review.
   Retain all relevant candidate IDs, with bounded display/pagination so omitted
   candidates cannot cause an automatic choice.

If an invalid optional company email is supplied, retain its field-specific issue
and usable phone/location values. Do not fail the accepted booking or treat the
email error alone as proof that the primary company evidence conflicts.

## Normalization

- Names: Unicode NFC, trimming, case folding and reviewed harmless punctuation /
  spacing handling. Do not remove meaningful name words, match substrings or
  introduce loose similarity selection.
- Phones: strip presentation characters; compare full numbers, preserving
  country codes. International numbers may compare directly. National numbers
  need explicit, reliable company-country context and a reviewed numbering rule.
  Never infer that context from the attendee, timezone or IP, compare suffixes,
  guess a country prefix, or discard an unknown extension to create a match.
  When no safe comparison is possible, show review rather than an error that
  prevents booking. Guidance may ask for an international-format business phone.
- Cities and regions: normalize Unicode, case and whitespace. No fuzzy city
  matching, guessed nicknames or broad service-area substitution. Known region
  codes may be canonicalized through an explicitly reviewed deterministic map;
  unsupported equivalences stay uncertain. Shared city names do not imply the
  same state or country.
- Email: trim and compare case-insensitively when handling optional context.
  Formatting validity is separate from business verification.

## Outcomes and examples

| Case | Expected result |
|---|---|
| Unique exact name + matching company phone; city absent | Automatic link. |
| Unique exact name + phone mismatch | Manual review, even though the name is unique. |
| Unique exact name + missing/unusable phone | Manual review; booking preserved. |
| Duplicate exact names + one matching company phone | Automatic link if comparable location does not conflict. |
| Duplicate names + shared phone + uniquely supported city | Automatic link with a recorded phone-and-city method. |
| Shared phone + same city on multiple candidates | Manual review unless supplied location context safely distinguishes one. |
| Shared phone + city missing on a competing candidate | Manual review; missing evidence is not an exclusion. |
| Matching name/phone + supplied location contradicts source location | Manual review. |
| Name/city agree but company phone is absent or different | Manual review. |
| No exact name, but phone belongs to another company | Not matched; no unrelated import. |
| Blank/invalid optional email + otherwise unambiguous primary match | Continue using usable company evidence; do not require email. |
| Archived identity or unresolved identifier conflict | Manual review. |
| Incomplete/stale/unavailable source | Pending/retry with saved data retained. |

These are planned acceptance expectations, not results against the current code.
The machine-readable [acceptance-cases.json](acceptance-cases.json) expands them
for Phases 6 and 7.

## Automatic booking and manual Refresh

Both new-booking automatic matching and missing-link resolution from the single
Refresh action must use the same policy and validated company evidence. Refresh
must not retain a hidden unique-name-only shortcut after the worker is updated.

Ordinary Refresh of an existing link updates its exact stored row, related
research and profile while preserving corrections. It does not silently replace
that link or reset its historical matching method. A later booking that names a
different company remains a review case.

An authorized user may resolve an uncertain match explicitly after inspecting
candidate name, company phone and location. Record actor/source/revision and the
manual decision. Replacing an existing link requires the existing confirmation.
Read-only users receive no mutation controls. The four protected historical
clients remain ineligible for these mutation paths, even for administrators.

## Optional verified company email

The current source has no separate verified Company Email field. The Baserow
administrator owns creating and populating that field under Horace's direction.
No field-creation script or Baserow write belongs to this integration.

Once a field is available, inspect its actual ID/type and the process by which
values are verified. Prepare an approved mapping to separate imported company
email, preserving mixed research/contact email and manual overrides. The booking
answer is separately submitted information and must not be relabeled as verified
source data.

Email remains optional supporting context under this revised policy. It does
not substitute for missing company phone or automatically settle an ambiguous
name/phone/city result. A future reliable email contradiction should prompt
review, not override primary evidence. Any future request to reinstate email as
an automatic tie-breaker requires an explicit policy revision. An unavailable
verified-email field does not block delivery of the phone/city policy.

## Publication, recovery and preservation

- Keep source binding, active membership, organization isolation, manual
  permissions, revision/lease checks, rate limits and bounded retries.
- Revalidate selected name, phone and any decisive city/location against the
  exact row fetched for import. A changed row requires retry/review, not stale
  publication.
- Carry normalized-policy inputs and a policy/version marker through durable
  booking storage, reconciliation and job fingerprints; do not mix an old
  queued input with a new interpretation silently.
- Preserve old linked match-method values for history and exact-row Refresh.
  A new phone/city method must be supported by additive constraints and guarded
  completion functions before compatible application code publishes it.
- Repeated webhook deliveries and reschedules remain idempotent and time-ordered.
  No new policy result may reassign a contact's historical meetings or duplicate
  CRM records. No bulk rematching/backfill or rollout-cutoff reset is included.
- Preserve last-good imports, profile provenance, corrections, notes, outcomes,
  manual pipeline stages and follow-ups. Missing information remains explicit.

## Phase boundary

Phase 2 freezes this contract for the subsequent staged implementation; it does
not assert that the current application follows it. Phase 3 prepares optional
location capture and compatible storage. Matching implementation is Phase 4,
manual Refresh alignment is Phase 5, and final reporting follows verification.
