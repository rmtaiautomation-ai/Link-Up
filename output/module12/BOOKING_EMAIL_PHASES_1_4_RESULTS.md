# Booking notifications and email — phases 1–4

Date: October 15, 2026 (Asia/Manila).

This is the original phases 1–4 implementation checkpoint. The subsequent Production code release and remaining setup dependencies are recorded in `BOOKING_EMAIL_RELEASE_STATUS.md`.

Result: the app/database/provider implementation for phases 1–4 is ready locally. Activation awaits the user's manual tasks. No production migration, external provider account creation, DNS change, scheduler activation or email delivery was performed. Phases 5–6 remain open.

## Implemented behavior

| Phase | Result |
|---|---|
| 1 — App alerts | PostgreSQL meeting lifecycle trigger creates preference-aware, deduplicated reschedule/cancellation notifications for active same-organization Primary Admin/Administrators. Meeting change, alert and queued-email changes are transactional. Uses the existing bell/unread infrastructure and Meetings target. |
| 2 — Resend setup/template | Server-only validated configuration, HTML/plain-text booking and updated-details templates, current guest-link rendering, HTTPS production origin, test-recipient override and a Resend API sender. Sender-domain/API-key verification and actual test delivery need the user's account setup. |
| 3 — Durable jobs | Forward migration queues a new confirmation five hours after first successful app persistence; a shorter-notice appointment queues promptly. Pending email uses current rescheduled details; attempted/sent confirmations generate a separate update job. Cancellation and ended/past appointments skip unsent jobs; unresolved prior attempts are held for review. Uses stable internal meeting IDs and booking versions. No historical backfill on migration. |
| 4 — Automatic sending/tracking | Protected POST worker, organization-bound activation cutoff, database leases, immutable retry payloads/provider keys, transient retries, bounded ambiguity review, signature-verified provider events and Admin delivery page. Minute-based Supabase Cron/Vault activation SQL is prepared. |

Mail is off by default. Test mode redirects recipients to a chosen test inbox. Switching mode or the test recipient after an attempt holds that frozen job for review. The activation cutoff prevents automatic sending of older backlog; the organization binding prevents unrelated QA/tenant jobs from being claimed.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Focused SQL/worker/config/template/endpoint/Admin page and existing Cal.com boundary regression | 90 passed across 6 files | `booking-email-phases-1-4-tests.txt` |
| Local production-build browser checks | 4 passed | `booking-email-phases-1-4-browser.txt` |
| Production build | Passed | `booking-email-phases-1-4-build.txt` |
| Typecheck | Passed | `booking-email-phases-1-4-typecheck.txt` |
| Scoped zero-warning ESLint | Passed | `booking-email-phases-1-4-lint.txt` |
| Forward SQL bundle equals the migration wrapped in a transaction | Verified | `APPLY_BOOKING_ALERTS_AND_EMAIL_JOBS.sql` |
| Phone/desktop email preview | Rendered, checked for horizontal overflow and visually inspected | `booking-email-preview-375.png`, `booking-email-preview-720.png`, `booking-email-preview.html` |

SQL tests execute the actual forward migration in embedded PostgreSQL/PGlite, twice to check repeatability, using representative organization/client/meeting fixtures and the repository's real `create_notification` function. They verify permissions, filtering, rollback after notification failure, job timing, lease recovery, frozen payloads, provider-event ordering and worker integration. This is not a claim that the migration has run on hosted Supabase. The browser tests use disposable live Supabase QA identities for Admin/member access but leave mail off; no production email table is required for the tested setup-error fallback.

Actual provider HTTP sending is mocked in automated tests. Real Svix signatures and stale/invalid signatures are exercised. No real five-hour wait, DNS verification, email receipt, Supabase Cron execution or post-rollout bell notification delivery is claimed. Those remain phase 5 acceptance checks.

New packages: `svix` (signature verification; Node 22+) and development-only `@electric-sql/pglite` (embedded PostgreSQL verification). `npm audit` reported 10 existing project findings; none were attributed to these packages or their newly added verifier dependency. Unrelated dependency upgrades were not included.

## Handoff

1. Follow `BOOKING_EMAIL_MANUAL_SETUP.md` when ready.
2. Apply only `APPLY_BOOKING_ALERTS_AND_EMAIL_JOBS.sql`, not the full project schema.
3. Configure Resend, the verified sender, the actual organization, a fresh activation cutoff and a test recipient. Deploy the prepared application in test mode.
4. Configure Resend delivery webhooks and the matching Vercel/Vault scheduler secret, then run `ACTIVATE_BOOKING_EMAIL_SCHEDULER.sql`.
5. Perform phase 5 QA and an actual five-hour test. Move to live mode with a new cutoff only after acceptance; finish deployment/report phase 6.

Open limitations: cron delivery is approximately at/after the due time (three jobs per run); email already in flight cannot be recalled; provider acceptance does not imply inbox/read confirmation; unresolved retries are held for review rather than retried beyond provider idempotency retention. Admin delivery tracking is read-only and refreshes on page reload. No existing customer stages, booking times, credentials or historical records were rewritten.
