# Module 13 final-review corrections

November 5, 2026, Asia/Manila.

This plan implements Horace's final review and Rommel's clarification that
Baserow **staging is intentional while testing**. It supplements the historical
Module 13 implementation plan and completion report without rewriting their
original results.

| Phase | Deliverable | Status |
|---|---|---|
| 1. Baseline | [Current source, booking fields, health and protected records](../output/module13/final-review/phase1/BASELINE.md) | Complete; read-only inspection. |
| 2. Matching contract | [Name + company phone, city support and optional email](../output/module13/final-review/phase2/MATCHING_CONTRACT.md) | Complete; documented for implementation, not deployed. |
| 3. Company location capture | Optional booking city, independent answer validation and compatible durable storage | Released; additive schema and optional public-event city question applied during Phase 7. |
| 4. Verification policy | Shared matcher, worker input and guarded publication | Released and activated for the same staging source; controlled scheduled matching passed. |
| 5. Refresh/review alignment | One Refresh action, consistent missing-link verification and location-aware review | Released; authorized and read-only production checks passed. |
| 6. Automated verification | [Expanded regression, SQL/access checks and build gates](../output/module13/final-review/phase6/RESULTS.md) | Complete within the recorded local/read-only scopes; future verified-email cases remain owner-dependent. |
| 7. Controlled live acceptance | [Actual scheduled work, authorized Refresh and preservation comparisons](../output/module13/final-review/phase7/RESULTS.md) | Complete within the recorded live scope; QA cleanup and all 14 protected-history comparisons passed. |
| 8. Short final report | Direct answers to Horace's four requests with accurate evidence and limits | Not started. |

The [implementation scope](../output/module13/final-review/phase2/IMPLEMENTATION_SCOPE.md)
identifies the affected components and safe sequencing. The
[acceptance cases](../output/module13/final-review/phase2/acceptance-cases.json)
are planned scenarios, not passing test results.

The [Phases 3-5 results](../output/module13/final-review/phase3-5/RESULTS.md) and
[implementation/release notes](MODULE-13-PHONE-CITY-IMPLEMENTATION.md) record the
275 focused tests, nine local browser checks and build gates already completed.
These checks do not replace Phase 6's full acceptance-case review or Phase 7's
controlled hosted release and live verification.

For new automatic links, a reliable company-phone match is required, but the
booking question remains optional: missing verification sends enrichment to
manual review while the booking succeeds. City is optional supporting evidence.
Email is optional and never substitutes for company phone. Baserow stays
read-only. Ordinary Refresh keeps its exact linked company and manual corrections.

The four protected duplicate records, their history and Ivan's manual pipeline
stage remain unchanged. No source switch, consolidation, new paid service or
bulk historical rematching belongs to this correction. An owner-provided verified
Company Email field can be mapped later; its absence does not block phone/city
implementation. A future authoritative live-source decision remains separate.
