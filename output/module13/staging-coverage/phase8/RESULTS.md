# Staging coverage release — final recorded results

November 6, 2026, Asia/Manila. Implementation and controlled acceptance complete; Horace approval pending.

- Verified runtime/schema repair commit: `7342f207828df11142fa222e46aafa2836acca8f`.
- Live source: staging database 263, coverage version 2, revision 4; original cutoff and binding retained.
- Populated prospect entry tables: Solar Leads Master 841 and RHIE_Companies 847. Related research is explicitly linked; empty/placeholder sources remain inactive.
- Initial local baseline: 519 passing tests across 26 files. The later corrective SQL file passed 29 tests and overlaps that baseline; counts are not added as independent suites.
- Isolated Preview: 19 distinct latest-result checks and cleanup passed. Its booking was synthetic hosted SQL, not a Cal.com vendor booking.
- Production: 31 distinct latest-result checks passed, including real Cal.com delivery, actual minute scheduling, manual import/profile/refresh, permissions, reschedule/cancel and cleanup.
- Solar profile: 672 characters, 2 source links; status current.
- Four protected clients: 14 full-row history table fingerprints unchanged.
- Cleanup: 2 fresh labeled QA clients archived; 2 temporary memberships suspended; vendor booking cancelled, temporary event/hook/mapping removed, Daily generations GET 404, no unfinished QA jobs. History retained.

The claim-isolation regression, its initial failed Production check and helper timing/assertion failures are retained in Phase 7 evidence. The repair was applied and a fresh scheduled request completed before expanded activation. No old failure is relabeled as a pass.

Relevant source/duplicate/race limits are in production-acceptance.json and the source contract. No deliberate live outage, bulk backfill, database switch or new media/inbox audit is claimed. Final email: ../../phase9/HORACE_STATUS_EMAIL.md.
