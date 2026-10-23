# Daily / Cal.com controlled booking proof

Updated October 22, 2026 (Asia/Manila).

The earlier booking-only public-room prototype is superseded by the
[combined plan's shared backend](DAILY_SHARED_BACKEND_PHASE2.md). Its dated
[initial results](../output/daily-calcom-poc/PHASE2_RESULTS.md) remain historical
evidence, not current hosted acceptance.

The existing signed `BOOKING_CREATED` handler commits the CRM client and
appointment through `create_calcom_booking`. For one exactly selected organization
and booking UID, its compatibility wrapper now calls `ensureDailyRoom`. That is
the same private-room service used by the shared member/guest preparation
endpoints; it stores resources in `daily_meeting_rooms`.

Both `DAILY_BOOKING_POC_ORG_ID` and `DAILY_BOOKING_POC_UID` must match. Empty
selectors disable provisioning. A saved booking whose provider preparation fails
returns a sanitized retryable response; the booking transaction is not silently
rolled back or duplicated. The service reserves before the provider request,
fences concurrent workers and reuses deterministic room identity on replay.
Provider resources are tracked separately from the app/Jitsi room ID.

Apply only `supabase/migrations/20261022000200_daily_shared_backend.sql` to the
existing Module 12 database. The old `20261022000100_daily_booking_poc.sql` is
historical and is not needed for this incremental update. Follow the
[shared setup instructions](DAILY_SHARED_BACKEND_PHASE2.md) before selecting any
hosted test booking.

A bounded acceptance now passes against **real Daily HTTP with local candidate
SQL and a locally signed webhook**. It creates a private room, confirms policy,
reuses it on replay, updates the fixed policy and retires/deletes it. See
[current results](../output/daily-migration/phase2/RESULTS.md). It does not contact
Cal.com, join a conference, send emails, apply hosted SQL or deploy the app.

Actual Cal.com vendor delivery is still a Phase 4 acceptance step. Full
reschedule/cancellation, link revocation and email integration are Phase 7.
Guest waiting/admission, app buttons and the five-hour reminder are not switched
to Daily by this preparation work. Phase 3 participant tokens are still required
before joining these private rooms through the app.
