# Booking/profile claim isolation correction

November 6, 2026, Asia/Manila. **Corrective SQL installed. Fresh scheduled Production refresh passed before activation; expanded acceptance and cleanup later passed.**

The compatible Production check found a regression introduced by the staging
coverage migration. Replacing `claim_crm_baserow_job` with a reconstructed body
dropped the job-kind filter installed by the October 30 profile migration. The
booking worker could then pick up profile jobs and cancel them as stale booking
work. The manual Preview dispatched the profile worker separately, so it did not
expose this scheduled interaction. The first scheduled Production check did.

The expansion remains inactive. Saved imports, summaries, manual corrections and
booking history were not erased. Two recent controlled/automatic profile requests
were observed cancelled as stale; these remain recorded, not relabeled passed.
The first compatible Production acceptance did not pass.

`20261106000200_baserow_profile_claim_isolation.sql` restores the existing
`match`/`refresh` kind filter through a checked, idempotent function-body patch.
It preserves the current signature, ownership, access privileges and all other
claim/lease/revision logic. It rewrites no jobs or company records, activates no
source and changes no schedules. Normal reconciliation and a fresh authorized
Refresh will be observed after the operator applies it.

Actual PGlite regression reproduced profile-job cancellation under both coverage
versions before repair. After applying the repair, the booking worker leaves the
entire pending profile job unchanged and the profile worker claims it normally.
The complete selected SQL file then passed **29 tests, 0 failed, 0 skipped**,
including repair idempotence and unchanged ownership/privileges. Separate before
and after result files are retained here.

The earlier 519-test baseline remains historical. The 29-test corrected SQL file
replaces its overlapping 26-test result; it is not an additional independent total.
No expanded Production acceptance or final report is claimed until the repair,
compatible workflow, activation and scheduled acceptance are verified.
