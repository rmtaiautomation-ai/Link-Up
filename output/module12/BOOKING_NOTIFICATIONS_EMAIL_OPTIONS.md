# Booking alerts and delayed client email — feasibility and options

Updated October 15, 2026 (Asia/Manila). Phases 1–4 application code is deployed to Production with sending confirmed off. Production SQL, provider/domain setup, scheduler activation and live lifecycle/email acceptance remain pending. See `BOOKING_EMAIL_RELEASE_STATUS.md`, `BOOKING_EMAIL_PHASES_1_4_RESULTS.md` and `BOOKING_EMAIL_MANUAL_SETUP.md`.

## Selected plan after user delegated the remaining timing decision

Keep the existing Cal.com availability configuration. Use immediate app lifecycle alerts and Resend with a Supabase job table/Cron worker for client email.

- Successful new booking: schedule the client email five hours after original booking success. If the meeting starts within that interval, send as soon as the booking has been saved instead. Do not send a booking thank-you for an already started/ended meeting.
- Reschedule: immediately notify active organization administrators. A pending client email keeps its original due time and uses the latest time/link. If the new meeting starts before that due time, bring the pending email forward to send promptly. If the original email has already been sent, send a separate updated-details email promptly so the client receives the new booking-specific guest link.
- Cancellation: immediately notify active organization administrators and skip any pending client booking email. Cal.com's existing cancellation email remains the client cancellation confirmation in this scope.
- Use the stable internal meeting ID for email jobs and deduplicate lifecycle events. Record email delivery states and retry temporary failures. Recheck the booking immediately before sending.
- Implement and verify app notifications first, then the delayed client email integration. Activating external email requires the organization's Resend account, verified sender domain and server-side API key configuration.

These are the implementation rules. The new features require the manual rollout before they are active in production.

## Implementation phases

This is the phased task breakdown requested by the user. The user authorized phases 1–4 and deferred manual account/setup tasks. Existing Cal.com availability stays in place.

| Phase | Scope and result | Completion checkpoint | Status |
|---|---|---|---|
| 1 — App reschedule/cancellation alerts | Add immediate notifications for active Primary Admin/Administrator accounts in the booking's organization. Show the client and changed/cancelled appointment details, with a working Meetings link. Honor booking notification preferences, deduplicate retries, and preserve pending delivery work when a meeting update succeeds but notification delivery fails. | Verify both alert types, correct recipients, unread/bell behavior, click-through, duplicate delivery, preference handling and organization isolation. Existing booking synchronization continues to pass. | Application released; database/provider activation and live acceptance pending |
| 2 — Email provider setup and template | Set up the organization's Resend account, verified sending domain/address and server-side API key. Prepare the thank-you/meeting-details template with the appointment timezone and meeting-specific guest link. | Domain verification succeeds and a test email reaches a designated test recipient with the correct sender, content and working guest link. Keep external client delivery disabled until the workflow is tested. | Application released; database/provider activation and live acceptance pending |
| 3 — Durable email jobs and timing rules | Add the job storage and booking-event logic. Schedule five hours after original booking success; bring forward for a meeting that starts sooner. Keep the original due time after rescheduling, update pending content from current data, and skip cancelled/already started/ended bookings. Create an updated-details job when a reschedule follows an already-sent email. | Verify timing boundaries, stable meeting identity, UID changes, repeated webhook deliveries, cancellation and already-sent behavior using controlled clocks and isolated QA data. No duplicate jobs or reset of the original delay. | Application released; database/provider activation and live acceptance pending |
| 4 — Scheduled sending and delivery tracking | Configure Supabase Cron to invoke a protected TypeScript worker about once a minute. Claim due jobs safely, recheck current booking/recipient/link, send via Resend, record provider ID/status, and retry temporary failures without duplicate sends. Add delivery-event handling if needed to distinguish provider acceptance from delivery/bounce. | Verify worker authorization, concurrent runs, retries, latest-link rendering and sent/failed/skipped states. Scheduled processing continues without an open browser. Timing is at or shortly after the target, not guaranteed to the exact second. | Application released; database/provider activation and live acceptance pending |
| 5 — Connected live acceptance | Use dedicated QA bookings and recipients to test new booking → app notification → delayed email; reschedule before and after email delivery; cancellation before email; duplicate delivery; and the short-notice exception. Use a test-only accelerated schedule where appropriate, then verify one real five-hour run. | Record actual production results and email receipt/link behavior. Cal.com confirmations, existing meeting cards, guest admission and ordinary booking alerts continue to work. Do not mark a five-hour real-time test passed from an accelerated test alone. | Production setup-state checks passed; lifecycle/provider acceptance awaits activation |
| 6 — Release record and report | Complete appropriate code/security/build checks, apply only required forward database changes, deploy the verified application, and record the exact production commit and final results. Release each working increment as needed for its phase's live checks; this phase consolidates the final handoff. | Report implementation status, automated versus live evidence, setup ownership, delivery monitoring/recovery steps and any remaining limitations. Claim completion only for checks actually performed. | Code deployment and handoff recorded; final live acceptance remains open |

At each checkpoint, report what changed, what passed, and any dependency needed for the next phase. Phase 1 can be implemented independently of Resend setup. This breakdown does not authorize sending test mail to real clients or creating paid provider subscriptions; use dedicated test recipients and the user's selected account/plan.

## Confirmed request

- Add immediate app notifications for booking reschedules and cancellations so administrators see the changes in Robots Helper.
- Send a separate branded client email five hours after the original booking succeeds. The user explicitly confirmed after booking, not before the meeting.
- Include the current appointment time/timezone and the correct meeting-specific guest link.

## Existing project support

The Cal.com webhook already handles booking creation, rescheduling and cancellation. Rescheduling preserves the app meeting ID while updating Cal.com's booking UID. The Meetings page has live updates plus a ten-second polling fallback.

The app already has notifications, a bell/unread display, booking notification preferences, and event-ID deduplication. The existing `create_notification` database function supports preference checks and duplicate suppression. The new lifecycle alerts can use that infrastructure; no email provider is needed for app alerts.

There is no installed Resend integration or configured email-job scheduler in the repository. Invitation email code is currently a placeholder, not an existing email delivery service.

## Proposed app behavior

- On a successful reschedule, notify active Primary Admin/Administrator recipients in the same organization: client name, old time, new time and timezone; clicking opens Meetings.
- On a successful cancellation, notify those administrators: client name and cancelled appointment time; clicking opens Meetings.
- Assigned-team notifications can use the same recipient pattern if requested. Deduplicate recipients and events, and honor booking notification preferences.
- Persist notification work with the booking change, or use a durable outbox, so a notification failure can be retried even when the booking update has already succeeded. Do not let the reschedule's duplicate-event return silently discard a pending alert.

## Email options

| Option | Fit | Tradeoff |
|---|---|---|
| Resend scheduled email | Smallest email integration; schedule at booking success + five hours | Content is prepared early. A changed link/time requires cancelling and replacing pending email content; cancellation handling must remain reliable. |
| Resend + Supabase job table/Cron | Recommended starting point: uses the existing database, checks current booking before sending | Requires a small SQL migration, scheduled worker and retry handling. A minute-based worker sends at or shortly after the five-hour target. |
| Resend + Upstash QStash | Delayed job delivery and retries; TypeScript worker reads the latest booking immediately before sending | Adds a scheduler account and signing configuration. Keep a durable job record for deduplication and failed sends. |
| Cal.com Workflows | Useful for Cal.com-owned confirmation/reminder templates | Need to inspect the actual plan/UI for an exact five-hours-after-booking delay and access to the app-generated guest link; not confirmed as meeting this full requirement. |

Resend supports scheduled email up to 30 days ahead and cancellation of scheduled sends. Five hours is within that limit. QStash supports delayed delivery and retries. Supabase supports periodic jobs through pg_cron/pg_net. Vercel Hobby's daily-only cron is unsuitable as the primary scheduler for a separate five-hour delay after every booking.

## Recommended TypeScript/database flow

1. Verify Cal.com's signed request and save the booking.
2. Create a durable email job keyed to the stable app meeting ID, due five hours after original successful booking. Repeated webhook deliveries must not reset the delay or create another job.
3. A secured worker claims due jobs and reloads the current meeting, client recipient, organization and booking UID.
4. Skip a cancelled/ended booking. Render the current time/timezone and guest URL using the configured production origin and current booking UID. A reschedule before send should not use the old link or automatically restart the original five-hour clock.
5. Send through Resend, store its email ID and delivery state, and retry temporary failures with database deduplication and provider idempotency safeguards. Record sent/failed/skipped states for administrators.

Use the existing meeting-specific `/guest/meeting/{currentBookingUid}` pattern rather than sending an internal room credential or an internal dashboard URL. A future stable guest-link design is optional additional work, not required for this proposal.

Suggested client content: thank-you text, client name, appointment title, date/time/timezone, and a Join Meeting button. Cal.com's immediate confirmation can continue separately.

## Setup and decisions before activating email

- Resend account/API key and a sender address on a domain the organization owns and verifies through DNS. A Gmail address can be the reply-to, but a public gmail.com domain cannot be verified as the organization's Resend sender domain.
- Choose Supabase Cron or QStash; keep secrets in provider configuration, not in source or chat.
- Timing exception selected above under the user's delegated decision: send promptly if an upcoming meeting starts before the original five-hour due time, and skip a cancelled/already started/ended booking.
- Test notification recipients/preferences/duplicates, five-hour calculation, latest-link rendering after reschedule, cancellation before send, retries and visible delivery failures. Use test recipients before enabling client delivery.

## Primary references

- Resend scheduling/cancellation: https://resend.com/docs/dashboard/emails/schedule-email
- Resend verified sender domains: https://resend.com/docs/dashboard/domains/introduction
- Resend scheduled update API: https://resend.com/docs/api-reference/emails/update-email
- Resend idempotency retention: https://resend.com/changelog/idempotency-keys
- Supabase scheduling: https://supabase.com/docs/guides/functions/schedule-functions
- QStash delayed jobs: https://upstash.com/docs/qstash/features/delay
- QStash delivery/retries: https://upstash.com/docs/qstash/api-reference/messages/publish-a-message
- Cal.com workflows: https://cal.com/features/workflows
- Vercel cron limits: https://vercel.com/docs/cron-jobs/manage-cron-jobs
