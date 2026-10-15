# Booking alerts and email — connected acceptance

Phases 1–4 have automated local evidence. This checklist records phase 5 separately: a simulated clock or mocked sender does not prove receipt, scheduler operation or a real five-hour delay. Use dedicated QA appointments and an inbox controlled by the operator. Do not use existing client bookings.

## Prerequisites

1. Apply `APPLY_BOOKING_ALERTS_AND_EMAIL_JOBS.sql` in the existing Supabase SQL Editor. Do not rerun the full schema or the manual pipeline fix.
2. Complete `BOOKING_EMAIL_MANUAL_SETUP.md`: verified Resend sender, production test-mode configuration, signed delivery webhook and Cron/Vault setup.
3. Check **Settings → Booking email delivery**: mode is **test**, storage is available, and the test recipient is configured. Keep the activation cutoff earlier than the QA job creation time.
4. Run the read-only preflight from the project root:

```powershell
node --use-system-ca scripts/check-booking-email-readiness.mjs --output output/module12/booking-email-readiness.json
```

The preflight cannot inspect deployed environment variables, Cron secrets or real email receipt. Resolve missing schema/route checks before testing. Environment presence in its report describes the local process only.

## Test record

Record the deployed application commit, internal meeting ID, old/current Cal.com booking UID, job ID, due time, first provider submission time, provider ID and outcome. Keep recipient addresses, API keys, signing secrets, full guest links and email content out of shared evidence.

| Check | Action | Required evidence | Result |
|---|---|---|---|
| New booking | Make a future QA booking through the real Cal.com form. | One app meeting, existing new-booking alert, one confirmation job due five hours after app persistence; no early email. | Pending setup |
| Reschedule before sending | Use that booking's Cal.com Reschedule link. | Same app meeting ID, new time/current UID; one lifecycle alert per enabled active admin, original email due time retained and latest details used. | Pending setup |
| Bell and link | Open the admin bell and its reschedule item. | Unread item appears; click opens Meetings with the updated card. Marking read clears its unread state. | Pending setup |
| Recipient boundaries | Check a second admin, member and other-organization account using dedicated QA identities. Disable one QA admin's booking preference and repeat a QA update. | Only eligible active same-org admins get lifecycle alerts; disabled preference is respected; ordinary members cannot read email jobs. | Pending setup |
| Accelerated sender check | In **test mode only**, move only a dedicated QA job's `due_at` to now. Let Cron run. | One submission to the designated test inbox; correct sender, time/timezone and current guest link; accepted then delivered status after signed provider callback. | Pending setup |
| Duplicate event/run | Replay the same QA webhook from Cal.com's delivery controls if available; observe another Cron run. | No additional meeting, lifecycle alert or email for the same event/job. | Pending setup |
| Reschedule after delivery | Reschedule the delivered QA meeting through Cal.com. | One updated-details job/email, current link and time, same internal meeting; admin alert. | Pending setup |
| Cancellation before send | Create another QA booking, then cancel from its Cal.com link before the confirmation is sent. | Meeting cancelled, one cancellation alert per eligible admin, unattempted pending email skipped and no client booking email sent. Cal.com handles its cancellation email. | Pending setup |
| Short-notice case | If the existing Cal.com availability permits an upcoming slot under five hours, book it. Otherwise use an isolated QA fixture, recording that it is synthetic. | Confirmation queues promptly rather than after meeting start. A cancelled/started/ended appointment is not sent a booking confirmation. | Pending setup |
| Real five-hour delay | Make a new future QA booking more than five hours away. Leave `due_at` unchanged and the browser closed. | No submission before `due_at`; submission at/after due time from Cron, actual inbox receipt and working guest link. Record UTC timestamps. | Pending setup; accelerated test cannot close this row |

If an earlier provider attempt timed out, cancellation/rescheduling can leave that job **Needs review**. Check Resend for delivery before any manual requeue. A message already submitted cannot be recalled.

## Release gate

Keep live client email off until the real provider, signed callbacks, Cron and five-hour checks pass. After acceptance, choose a fresh activation cutoff and switch to live as described in the manual setup guide. Do not count held older/test jobs as newly eligible client messages. Archive the completed test record with the exact release commit and deployment URL.
