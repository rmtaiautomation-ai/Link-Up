# LinkUp incoming-call notifications — setup and operations

This adds optional Web Push to existing person-to-person and team ringing signals. It does not replace Daily, change roles, extend the 35-second ringing window or add native phone-style continuous ringing.

## Production activation

1. Review/apply `supabase/migrations/20261110000100_call_push_notifications.sql` in the existing matching Supabase project. It adds two isolated tables and narrowly granted functions; it does not rewrite existing records or policies. Do not replay the full historical SQL bundle.
2. A key pair was prepared locally in `.env.call-push.local` for this work. On a fresh checkout only, if that file is absent, run `node scripts/generate-call-push-keys.mjs` once. The file is ignored by Git; do not paste it into reports or commit it. Reuse that key pair for subsequent deployments; the script refuses to overwrite it.
3. Configure `CALL_PUSH_ENABLED`, `CALL_PUSH_PUBLIC_KEY`, `CALL_PUSH_PRIVATE_KEY` and `CALL_PUSH_SUBJECT` in the existing Vercel project's **Production** server environment using the generated file. None uses a `NEXT_PUBLIC_` prefix. Keep the private key server-only. Do not replace any existing provider credentials.
4. Deploy the scoped release. Verify the migration, signed-in `/api/call-push` configuration and `/settings`. Keys are runtime server configuration; after changing the environment redeploy as required by Vercel.
5. Close all existing LinkUp tabs/windows and reopen to activate the updated worker normally. The enable control checks the active worker using a message channel. No forced reload during a call is introduced.
6. In **Settings → Incoming-call notifications**, tap **Enable call notifications** and allow the browser/OS prompt. An installed iPhone/iPad Home Screen app is required on supported iOS versions. Each device is opted in separately.
7. Test with approved QA accounts on actual Android Chrome and installed iPhone LinkUp, recording browser/OS versions, delivery delay, sound, lock status and call outcome. Do not declare real-phone success from synthetic tests.

No paid push platform, separate Firebase application or new scheduler is required. The existing server sends signed, encrypted requests directly to the browser-provided push endpoint. Normal hosting/database usage still applies.

## Device and account behavior

- Permission alone is insufficient: the signed-in subscription must be saved successfully. UI success means registration succeeded, not that a phone delivery test passed.
- A subscription is bound to a Supabase `auth.sessions` row. Current active organization membership and session eligibility are checked when targets are claimed. Expired/deleted sessions cannot enrol using an old JWT; session deletion cascades subscription rows.
- The existing global logout explicitly removes that account's subscriptions before signing out, matching its existing global scope. Sign in and enable again afterward. No new JWT expiry/revocation rules are applied to other modules.
- Up to ten subscriptions per account. This first version accepts the exact FCM, Mozilla and Apple push-service hosts listed in `lib/push/validation.ts`. Other endpoints receive an unsupported-subscription error; they must be reviewed before extending the allowlist.
- **Disable on this device** removes server routing and unsubscribes the browser. If another account previously used the same browser, disable/reset notifications before enabling the new account. Account ownership cannot be silently taken over.
- Existing tabs can retain a subscription when a session expires, but server eligibility blocks delivery; a later sign-in requires opt-in/rebinding. Other devices may still receive calls when this device is disabled.

## Delivery limits and privacy

`next/server` `after` keeps delivery outside the caller response. SQL claims each signal/subscription once; dispatch uses concurrency five, a 20-second dispatch budget, bounded provider requests and short TTL. Database lookup/cleanup also use timeouts. Delivery is best effort: there is no new persistent queue or automatic retry for transient errors. It must not make an existing call fail. Provider acceptance is not proof of device display.

Alerts use a generic title/body and a signal ID plus expiry. No caller name, message, client record, credential or meeting token is exposed on the lock screen. The worker creates no response cache. Clicks open a fixed same-origin route without replacing an active conference; current session, recipient and call status are checked again. Answering uses the existing banner and separate meeting-tab flow.

The app closes matching system alerts when it observes the call finish. Background cancellation/answer events cannot reliably recall already delivered OS alerts. A delayed/in-flight alert may remain after cancellation or logout; it contains no caller identity and cannot itself grant access or join a call. Late pushes use neutral update text. On tap, stale calls are unavailable.

Focus/Do Not Disturb, notification settings, offline periods, browser force-stop and OS restrictions can delay/silence delivery. No guaranteed 35-second arrival, automatic microphone access, native call screen or repeating background ringtone is promised.

## Diagnostics, rollback and verification

- Server logs contain counts (`selected`, `sent`, `failed`) and fixed messages only. Never log endpoint URLs, auth keys, complete provider error bodies or payload credentials.
- 404/410 endpoints are deleted only if their identity/keys still match the attempted subscription. Transient failures are not blindly retried.
- To stop sending, set `CALL_PUSH_ENABLED=false` and deploy that configuration. Existing in-flight alerts cannot be recalled. Users can disable at Settings or in their OS.
- Revert only this feature's application files if needed; retain the isolated tables initially, so rollback does not purge history. Existing authentication/providers and schedules are untouched. Do not rotate the key pair casually; existing subscriptions depend on it.
- Local test results and device acceptance status are in `output/call-notifications/`. Synthetic worker/browser tests are not proof of external push delivery or locked-phone ringing.
