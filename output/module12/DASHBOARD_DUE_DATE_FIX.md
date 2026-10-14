# Dashboard follow-up timestamp crash

Reported on October 15, 2026 (Asia/Manila). Admin and Member accounts saw the root error boundary. Vercel logged `RangeError: Invalid time value` for GET `/`, digest `110675012`.

The deployed compiled stack points to `formatDueDate` while mapping follow-up card rows. Read-only inspection confirmed an active follow-up's valid `due_date` was `2026-10-30T00:00:00+00:00`. Module 8 stores this field as TIMESTAMPTZ, but the older dashboard formatter appended `T00:00:00` to every value, creating an invalid date.

The formatter now accepts full timestamps directly while keeping legacy date-only values local. It normalizes the parsed date to the local calendar day before comparing today/tomorrow/overdue, and safely displays `No due date` for missing or unparseable values. Saved follow-ups and customer records were not modified; no SQL rollout is required.

Verification: 8 focused date tests passed; 2 production-build browser tests passed with disposable QA Admin/Member accounts, a real TIMESTAMPTZ follow-up, and refresh persistence. Typecheck, scoped zero-warning ESLint and production build passed. Evidence: `dashboard-date-unit-tests.txt`, `dashboard-date-browser.txt`, `dashboard-date-typecheck.txt`, `dashboard-date-build.txt`.

Deployment evidence is recorded separately in `dashboard-date-deployment-status.json`. The final live check is refreshing the user's dashboard after the corrected deployment.
