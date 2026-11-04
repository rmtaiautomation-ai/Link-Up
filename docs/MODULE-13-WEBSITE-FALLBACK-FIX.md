# Module 13 — missing Website fallback

November 4, 2026 · Asia/Manila.

FlexPro Renovation (RHIE_Companies row 54) has `flexprorenovation.com` in the
reviewed Website Domain field (8154), while Website (8164) is empty. Previously
the CRM imported an empty website and the profile attempt returned
`no_useful_text`, despite an available company address.

The shared import builder now prefers a nonblank Website value, otherwise turns
a valid bare Website Domain into an HTTPS URL. This applies to both automatic
booking imports and authorized manual Find/selection/Refresh. Domain provenance
is retained. Existing Website values retain precedence; an invalid nonblank
Website is not silently replaced with a different address.

The fallback accepts hostnames only. Credentials, ports, paths, query strings,
fragments, malformed labels and IP addresses are rejected. Existing profile DNS
address checks, connection pinning, redirect restrictions, robots checks, TLS
verification, timeouts and source extraction remain in place.

No schema/field-contract change, migration, Baserow write, source activation,
schedule change, paid service or historical backfill is required. Clean Domain
(8232) is not added to the reviewed mapping; the existing Website Domain suffices.
Existing client field overrides remain protected by the same publication rules.

## Existing-record refresh

After deploying, open the affected client and select **Refresh from Baserow**.
The website should display `https://flexprorenovation.com/`. Then select
**Refresh Company Profile**, allow the scheduled worker to finish, and reload or
select **Check profile status**. This explicit sequence repairs saved records
without a bulk update. A website can still be unavailable or restricted; the
fallback does not guarantee every company's site can produce a summary.

## Verification

- 138 focused tests passed across import, real local booking/CRM/profile SQL,
  fallback validation and profile transport/extraction. The manual recovery case
  uses the explicit source Refresh then profile Refresh workflow.
- 83 additional worker, manual-action permission, route and CRM UI tests passed.
  These are separate files from the focused run: 221 tests across 10 files total.
- Changed-file ESLint, TypeScript and the local production build (Webpack) passed.
  The isolated worktree shares dependencies from its parent, which the default
  Turbopack workspace boundary could not resolve; no build checks were disabled.
- Read-only live Baserow row 54 resolved to `https://flexprorenovation.com/`.
  The guarded public-site reader followed the permitted www redirect, read the
  homepage and About Us page, and generated a 1,036-character sourced summary.
  This probe did not write the summary into production CRM.
- The saved production client requires the two refresh actions above; the
  read-only probe is not evidence of a completed production publication.

Original Module 13 release evidence remains historical. This correction closes
the Website Domain fallback gap found during the owner's manual test.
