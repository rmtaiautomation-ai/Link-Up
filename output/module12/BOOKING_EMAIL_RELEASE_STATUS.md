# Booking alerts and email — release status

October 15, 2026, Asia/Manila.

Application commit `dc3bdf821b550776c15d52a4924f67876da6921d` was pushed to `main` and successfully deployed to Vercel **Production** at **23:06:13 Asia/Manila** (15:06:13 UTC). [Vercel deployment](https://vercel.com/ells-projects-d87f5258/robots-helper/Frr6Saomds5QbMMVdfr8kefV5MQp).

**Code release and setup-state checks are complete. Live lifecycle alerts and client emails are not activated. Phase 5 acceptance and final live signoff remain pending setup.** This is a status report for the added booking notifications/email feature, not a blanket Module 12 signoff.

## Completed

- Released the phases 1–4 application, forward SQL, templates, durable worker, signed delivery endpoint and Admin monitoring page.
- Repeated the 90 focused checks, four local production-build browser checks, zero-warning scoped ESLint and production build with TypeScript verification; all passed.
- Verified the exact application commit's successful Production deployment using authenticated GitHub/Vercel deployment metadata.
- Ran four checks against the real production URL with disposable QA identities: Admin monitor/setup state, Admin dashboard, member denial for email records and member dashboard; all passed. QA identities/data were cleaned up.
- Confirmed production displays **off. Email sending is off.** The unsigned worker endpoint returns 401 and the unconfigured delivery webhook returns 503. No booking email was sent and no scheduler was activated.
- Prepared the read-only `scripts/check-booking-email-readiness.mjs` checker and the detailed `BOOKING_EMAIL_LIVE_ACCEPTANCE.md` test record.

## Verified setup dependencies

The read-only hosted check found that `meetings.booking_version` is absent (`42703`) and the two new email tables are absent (`PGRST205`). The deployed Admin page handles this with a setup message. Consequently, new reschedule/cancellation lifecycle alerts are not installed yet either; those require the same forward SQL trigger.

The local environment has no Resend API key, sender, activation cutoff, test recipient, Cron secret or Resend signing secret. This is a local presence check, not a readback of Vercel secret values. The production UI independently confirms global sending is off, and the delivery endpoint independently confirms its signing setup is missing. The available Supabase application credential cannot execute arbitrary schema SQL; no database-management credential or usable signed-in SQL Editor browser session was available. No production DDL or external account/DNS change was attempted.

## Next manual actions

1. Run **`APPLY_BOOKING_ALERTS_AND_EMAIL_JOBS.sql`**, not `APPLY_MODULE12_MANUAL_PIPELINE_FIX.sql` or the full schema. This installs lifecycle alerts and the email queue without sending email or backfilling old appointments.
2. Follow `BOOKING_EMAIL_MANUAL_SETUP.md` to verify an owned sender domain in Resend, configure Vercel in **test mode** with a controlled test inbox, add the signed Resend webhook and redeploy.
3. Configure matching Vault secrets and run **`ACTIVATE_BOOKING_EMAIL_SCHEDULER.sql`** while still in test mode.
4. Complete `BOOKING_EMAIL_LIVE_ACCEPTANCE.md`, including actual Cal.com reschedule/cancellation delivery, bell/unread/click behavior, actual test inbox receipt, signed provider delivery events, Cron operation and one unchanged real five-hour run.
5. Only after acceptance, select a fresh activation cutoff and enable live sending. Until then, phase 5 and final live acceptance in phase 6 remain open.

## Evidence

| Evidence | Meaning |
|---|---|
| `booking-email-release-tests.txt` | 90 focused automated checks, including real embedded PostgreSQL migration/worker behavior; outbound sender mocked |
| `booking-email-release-browser.txt` | Four local production-build browser checks; email off |
| `booking-email-release-build.txt` | Successful production build with TypeScript verification |
| `booking-email-deployment-status.json` | Exact application commit, Production success and deployment timestamp |
| `booking-email-production-smoke.json` | Four passed production browser checks and confirmed QA cleanup |
| `booking-email-readiness-before-release.json` | Missing hosted migration and old production endpoints before release |
| `booking-email-readiness-after-release.json` | New protected production endpoints; hosted database activation still pending |

Provider receipt, sender verification, actual Cron execution and the real five-hour wait have **not** been tested. No accelerated or mocked result is counted as those checks passing.
