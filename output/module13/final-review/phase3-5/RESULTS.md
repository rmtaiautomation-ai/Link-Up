# Module 13 final review - Phases 3-5

November 5, 2026, Asia/Manila. Local implementation is complete and ready for
Phase 6's expanded validation. Hosted activation and the booking-form edit remain
release steps, not completed live changes.

| Phase | Implemented | Environment status |
|---|---|---|
| 3. Company location | Optional company-city/region/country parsing, independent field issues, compatible durable storage/recovery/replay and a reviewed City-question change plan | Migration and form plan prepared. Neither applied online. |
| 4. Verification | Exact company name plus business phone; city supports disambiguation; uncertain/conflicting details require review; selected-row rechecks and versioned jobs | Tested locally. Existing hosted policy remains active. |
| 5. Single Refresh | Same verification for missing links; exact-row Refresh for existing links; company-phone/location inputs and candidate previews; protected corrections, confirmation and actor audit | Actual component and actions checked locally. No new hosted release. |

## Results

- **275 focused tests passed, 0 failed, 0 skipped across 10 files.**
- **9 local Chromium component checks passed**, including phone/city forwarding,
  explicit candidate review/confirmation, automatic profile status, keyboard use,
  duplicate clicks, read-only controls and a 390px layout.
- TypeScript, changed-file ESLint and the Webpack production build passed.
- Local SQL tests applied and reapplied the actual migration, exercised signed
  booking capture, city-assisted matching, source-row changes, invalid email
  isolation, stale lease rejection, authorization, audit and publication guards.
- A read-only hosted comparison found the four protected clients and the **14
  scoped history-table snapshots unchanged**, including Ivan's manual stage.
  Source configuration was unchanged. Seven existing local application files
  changed as authorized; no hosted migration or record change occurred.

The tests are implementation checks, not completion of the entire 52-case
acceptance plan or fresh hosted end-to-end acceptance. An old-policy fixture is
retained explicitly for queued-job compatibility. New jobs receive the stricter
policy only after its reviewed release activation.

## Key decisions implemented

Missing business phone causes review for a new automatic link, while the booking
succeeds. City alone and optional email cannot substitute for company phone.
Unknown location on another phone-matched candidate is not used to manufacture
a unique result. Attendee phone/location and display corrections are not reused
as company-verification answers.

Ordinary Refresh retains its existing row even when the older booking had no
phone or city. Explicit manual selection remains permitted for authorized users
and requires confirmation when replacing an existing link.

Optional company-email booking storage stays separate from attendee email.
The mixed Baserow Email field is not promoted to verified company email. No
verified Company Email source field was invented or created; the Baserow
administrator's field and verification process remain a future dependency.

## Release preparation

- Migration: `supabase/migrations/20261105000100_baserow_company_phone_city_policy.sql`.
- Read-only schema/access check: `supabase/ops/VERIFY_COMPANY_PHONE_CITY_POLICY.sql`.
- Release-only activation: `supabase/ops/ACTIVATE_COMPANY_PHONE_CITY_POLICY.sql`.
- Booking-form preparation/application: `scripts/prepare-company-city-question.mjs`.

The schema defaults to the existing worker policy so schema installation alone
does not change live matching. Activation is guarded against the wrong source,
missing protections and outstanding jobs. Compatible code must be released and
checked before activation. The City-question application rejects stale form
plans and unexpected event/source identities. It adds only optional City and
clarifies the company-phone label on the previously approved event.

See [implementation and release order](../../../../docs/MODULE-13-PHONE-CITY-IMPLEMENTATION.md).

## Evidence

- [Focused test execution](focused-tests.json).
- [Local browser checks](browser/browser-component-check.json).
- [Prepared booking-form change](company-city-form-plan.json).
- [Hosted preservation comparison](preservation-verification.json).
- [Quality summary](validation.json).

No code was pushed or deployed, no migration or policy activation was executed
against the hosted database, and no vendor booking, email, meeting session,
Cal.com configuration change, permission change or Baserow write occurred here.
The existing final email report has not been relabeled as a new-policy release.
