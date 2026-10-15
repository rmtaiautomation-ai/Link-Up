# Manual setup after phases 1–4 implementation

The application code is deployed to Production. During guided setup, the user applied the forward SQL (the new columns/tables were confirmed by read-only checks) and verified `robotshelper.com` in Resend. Vercel test-mode and webhook settings are being configured. Scheduler activation, real email delivery and live acceptance remain pending. See `BOOKING_EMAIL_RELEASE_STATUS.md` for the original release evidence.

## 1. Apply the forward database correction

**Completed on the current hosted project during guided setup. Continue with provider/environment setup; do not rerun this SQL for each later step.**

Run `output/module12/APPLY_BOOKING_ALERTS_AND_EMAIL_JOBS.sql` in the existing Supabase SQL Editor. Run only that file, not the full schema. It creates the admin alerts and email queue infrastructure. It does not backfill old appointments or send email. The SQL runs in a transaction.

The new reschedule/cancellation alerts take effect after this SQL is applied, even while client email sending remains off. They go to active same-organization Primary Admin/Administrators whose booking notifications are enabled. Duplicate updates do not create another alert. Alert creation and the meeting change commit together, so a failed alert insert causes a retryable meeting-update failure rather than losing the alert.

## 2. Set up Resend and the sender domain

1. Use the organization's Resend account, or create one on its chosen plan.
2. Add a domain/subdomain the organization owns. Follow Resend's DNS instructions at the domain's DNS provider and wait for verification.
3. Choose a sender on that verified domain, for example `Robots Helper <bookings@YOUR-DOMAIN>`.
4. Create a sending API key. Keep it in Vercel environment variables; do not paste it into chat or commit it.
5. Choose a designated test-recipient address you control. Test mode redirects all email to that address.

Resend cannot use a public gmail.com address as an owned sending domain. You may use your Gmail address as the Reply-To address. Confirm the chosen provider plan's limits in its dashboard; no paid subscription was created for you.

## 3. Configure Vercel Production variables, starting in test mode

| Variable | Value |
|---|---|
| `BOOKING_EMAIL_MODE` | `test` initially; `off` pauses claiming; `live` only after acceptance |
| `RESEND_API_KEY` | Resend sending key |
| `BOOKING_EMAIL_FROM` | Verified sender, such as `Robots Helper <bookings@YOUR-DOMAIN>` |
| `BOOKING_EMAIL_REPLY_TO` | Optional monitored reply address |
| `BOOKING_EMAIL_SITE_URL` | `https://robots-helper-two.vercel.app` or the actual production origin; no trailing path |
| `BOOKING_EMAIL_ORG_ID` | UUID of the real organization receiving Cal.com bookings; can fall back to `CALCOM_ORG_ID` if this variable is omitted |
| `BOOKING_EMAIL_START_AT` | Current activation time in ISO UTC, e.g. from `new Date().toISOString()`; choose a new cutoff when moving from test to live |
| `BOOKING_EMAIL_TEST_TO` | Your designated test-recipient email; required in test mode |
| `BOOKING_EMAIL_CRON_SECRET` | New random secret of at least 32 characters |
| `RESEND_WEBHOOK_SECRET` | Resend delivery-webhook signing secret, created in the next section |

Use the same organization as the existing Cal.com integration. The worker only claims jobs in that organization created at/after the activation cutoff. This prevents old backlog or unrelated QA organizations from being mailed automatically. Old jobs remain visible but ineligible; changing the cutoff backwards can make old jobs eligible.

Generate a cron secret locally, for example:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Save variables for Production and deploy the new code with those settings. The installed Svix verifier requires Node.js 22 or later; select a supported Node 22/24 runtime in Vercel if the project has an older runtime override. Local build verification used the workspace's installed Node.

## 4. Configure delivery-status webhooks in Resend

Create a webhook endpoint:

```text
https://robots-helper-two.vercel.app/api/webhooks/resend
```

Subscribe to `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed`, and `email.suppressed` if available in your dashboard. Put its `whsec_...` signing secret into Vercel `RESEND_WEBHOOK_SECRET`, then redeploy. This is different from the Resend API key and the Cal.com signing secret.

An all-events subscription is also supported: signed events outside those seven types are acknowledged and ignored without requiring email-specific fields. Tracked delivery events still require valid delivery data, and all requests still require a valid signature.

The endpoint verifies real Svix signatures and timestamps. It stores minimal event identifiers/statuses, including events that arrive before the worker saves the provider ID. Repeated events are deduplicated. Late sent events cannot overwrite a delivered/bounced/complained result.

## 5. Activate the Supabase schedule

1. Enable `pg_cron` and `pg_net` in Supabase Database Extensions if needed.
2. In Supabase Vault, create `booking_email_worker_url` with the full worker endpoint:
   `https://robots-helper-two.vercel.app/api/cron/booking-emails`.
3. Create Vault secret `booking_email_cron_secret` with exactly the same value as Vercel `BOOKING_EMAIL_CRON_SECRET`.
4. While Vercel remains in **test mode**, run `output/module12/ACTIVATE_BOOKING_EMAIL_SCHEDULER.sql`.

The schedule calls the protected worker every minute. No Vercel cron subscription is required. It processes up to three jobs per invocation; a backlog may take additional runs. A queued email is sent at or shortly after its target, rather than at an exact second.

Optional read-only checks:

```sql
select jobid, jobname, schedule, active
from cron.job where jobname = 'robots-helper-booking-emails';

select id, status_code, timed_out, error_msg
from net._http_response order by id desc limit 10;
```

## 6. Check test mail before enabling clients

Use dedicated QA appointments and recipients. Open **Settings → Booking email delivery** as an Administrator to see queued, retry, accepted, delivered, skipped and review states. An ordinary member cannot inspect job records.

For an accelerated test, after confirming mode is `test`, an operator can move only the dedicated QA job's `due_at` forward in SQL. Keep that result separate from the still-required real five-hour test. Do not change real client appointments or the production five-hour rule for testing.

Check all of these in phase 5:

- A new future booking queues a confirmation for five hours after first successful app booking persistence.
- A meeting starting sooner queues promptly, and an already started/ended/cancelled meeting is skipped.
- A reschedule before send retains the original due time but uses the latest guest link/time. A sooner meeting brings the due time forward.
- A reschedule after an attempted/sent email queues separate updated details. A superseded pending update is skipped.
- Cancellation skips unattempted pending jobs and generates the app alert. Jobs with an unresolved prior provider attempt are held for review because delivery may already have occurred. Cal.com continues its own cancellation email.
- Duplicate Cal.com events, overlapping cron runs and temporary provider failures do not knowingly send duplicate messages.
- Confirm receipt and a working current guest link on the intended devices; confirm one actual five-hour run.

After acceptance, set a **fresh** `BOOKING_EMAIL_START_AT`, switch to `live`, and redeploy. Only new jobs at/after that cutoff become eligible. Pending test-mode payloads are never reused as live emails.

## Pause and recover

- Pause sending: set `BOOKING_EMAIL_MODE=off` and redeploy, or unschedule `robots-helper-booking-emails`. Requests already submitted to Resend cannot be recalled.
- Temporary network/429/server failures retry with the exact frozen payload and stable provider idempotency key.
- A timed-out worker lease can be reclaimed after two minutes. Provider acceptance followed by a database failure is recovered using the same provider identity/content.
- Ambiguous outcomes beyond eight attempts or a conservative 20-hour retry window are held for review rather than risk sending again after Resend's 24-hour idempotency retention. Compare the job's provider record in Resend before any manual requeue; do not blindly reset payloads/attempts.
- `accepted` means Resend accepted the message. `delivered` means the receiving mail server accepted it; neither proves the recipient read it.
- A cancellation/reschedule racing with an email already in flight cannot unsend that email. The worker rechecks immediately before sending, and a reschedule queues updated details when necessary.

## References

- https://resend.com/docs/api-reference/emails/send-email
- https://resend.com/docs/dashboard/domains/introduction
- https://resend.com/docs/webhooks/verify-webhooks-requests
- https://resend.com/changelog/idempotency-keys
- https://supabase.com/docs/guides/functions/schedule-functions
