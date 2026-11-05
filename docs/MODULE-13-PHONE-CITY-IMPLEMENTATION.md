# Module 13 final review: Phases 3-5 implementation

November 5, 2026, Asia/Manila. This records the original local Phases 3–5
implementation. It was subsequently released and activated during
[Phase 7](../output/module13/final-review/phase7/RESULTS.md), after
[Phase 6 validation](../output/module13/final-review/phase6/RESULTS.md).

## Phase 3: company-location capture

- The existing signed webhook parser reads explicit Company City, Company
  Region/State and two-letter Company Country answers in addition to the existing
  optional Company Phone and Company Email answers. Attendee fields are not
  fallbacks. Only Company City is proposed as a new booking question.
- Validation issues are stored per field. An invalid optional email retains
  valid phone/location; invalid business phone or location requires review.
- The additive migration extends booking intents, answer validation, replay,
  reschedule, recovery and job fingerprints. Absent answers retain the existing
  value; explicit blanks clear only their own field. Conflicting same-timestamp
  replay flags only the changed field instead of erasing unrelated answers.
- The reviewed contractor event's optional City question and business-phone
  label are prepared, but not applied. Other fields, email optionality, event
  identity, schedule, pricing and meeting location remain preserved.

## Phase 4: shared verification

- New-policy automatic jobs require exact normalized company name plus usable
  business phone. City/region/country can distinguish otherwise ambiguous phone
  candidates. Unknown location on a competing candidate is not silently excluded.
- No phone/city substitution from personal contact data, suffix-phone matching,
  loose name matching, or email-only automatic selection is introduced.
- The adapter includes City 8159 and State 8158 in its complete snapshot. Source
  identity, schema, pagination, freshness, archive and organization guards remain.
- Selected source-row name, phone and decisive location are rechecked before
  publication. Changed data cannot publish a stale identity.
- New jobs have an explicit `company-name-phone-city-v1` marker and a phone/city
  method where appropriate. Jobs without a marker use the explicitly pinned
  historical policy while valid; existing source/revision checks still apply.
  Old linked methods remain usable for exact-row Refresh. Nothing bulk rematches
  or reassigns historical clients or meetings.

## Phase 5: one Refresh action

- Existing links refresh their exact saved row and profile. A missing link uses
  the shared new-policy matcher; there is no unique-name-only shortcut.
- Authorized users can use company-specific booking defaults or enter business
  phone and location when reviewing a match. Searching a different company clears
  the old defaults; source display fields and local corrections are not copied
  into booking verification inputs.
- Candidate previews include city, region and country. Explicit selection and
  replacement confirmation remain available. A validated request records its
  actor, policy, mode and company evidence in the existing audit trail.
- Saved answer context is read through a narrow authenticated function with
  current client/source/protection checks. It does not expose raw attendee data
  or return company-email values in the new verification DTO.
- Automatic profile monitoring, last-good information, manual corrections,
  read-only views and the single primary Refresh button remain.

The verified Company Email source field is still absent. Its creation and
verification belong to the Baserow administrator. No Baserow write or guessed
field ID is included. The existing separately stored optional booking email and
mixed source research email remain distinct.

## Local validation completed

- 275 focused tests passed across 10 files, with no failures or skips. Coverage
  includes new matching cases, signed booking/SQL storage, independent email
  validation, replay/recovery, source-row changes, SQL publication guards,
  permissions/audit, Refresh and retained historical-policy compatibility.
- Nine actual-component Chromium checks passed using mocked actions, including
  phone/city forwarding, explicit review/confirmation, keyboard use, duplicate
  clicks, read-only display and 390px layout. These are not hosted auth tests.
- TypeScript, changed-file ESLint and the Webpack production build passed.

This is focused implementation validation. It does not mark every Phase 2
acceptance case or the full Phase 6/7 workflow as passed. The historical
real-source local browser fixture now loads the compatible migration but pins
its automatic-job path to the legacy policy; it is not new-policy acceptance.

## Reviewed release order

1. Complete Phase 6's expanded regression and review.
2. Apply `supabase/migrations/20261105000100_baserow_company_phone_city_policy.sql`.
   Run `supabase/ops/VERIFY_COMPANY_PHONE_CITY_POLICY.sql`. The new source policy
   column defaults to legacy: installing the schema alone does not activate
   strict worker matching, edit source data or change schedules.
3. Deploy the compatible application and verify auth/Refresh/worker access.
4. When outstanding company jobs are drained/reviewed, run
   `supabase/ops/ACTIVATE_COMPANY_PHONE_CITY_POLICY.sql` for the exact existing
   staging binding. Normal source revision checks remain active; never clear
   leases or reset the rollout cutoff. Normal reconciliation can recover stale
   work; there is no historical prospect sweep.
5. From the project root, run `node --use-system-ca scripts/prepare-company-city-question.mjs --prepare`
   to refresh and review the form plan. After compatible release and activation,
   `--apply-reviewed-plan` adds the optional City question and clarifies the
   business-phone label on event 7287892 only. It rejects stale form plans and
   unexpected source/event identities; no new event or webhook is created.
6. Complete Phase 7's labeled live tests, cleanup and protected-data comparisons.
   Prepare the short final status report in Phase 8.

No schema application, policy activation, deployment, hosted Refresh action,
booking creation, source edit or permission change was performed during this
local implementation. The original final-report file remains historical until
the revised behavior is verified and released.
