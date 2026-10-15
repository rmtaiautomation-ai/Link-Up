# Resend all-events subscription compatibility

October 15, 2026, Asia/Manila.

The user selected all webhook events during guided Resend setup. Review found that the original endpoint checked email-specific fields before ignoring untracked event types. A valid signed non-email event could therefore receive 400 rather than the promised ignored response.

The endpoint now verifies the signature first, checks the event type, acknowledges untracked types with `ignored: true`, and validates email-specific fields only for the seven tracked delivery events. Invalid signatures remain rejected before parsing or database access. Malformed tracked deliveries remain rejected, and database failures remain retryable.

Two new regression cases reproduced the original 400 behavior before correction. After the fix, all 17 route checks pass, as do scoped zero-warning ESLint and the production build including TypeScript verification. Evidence: `booking-email-all-events-tests.txt` and `booking-email-all-events-build.txt`. No provider email, booking change or scheduler activation was performed.

Guided setup also generated a random 64-character scheduler secret, activation timestamp and the existing integration organization ID in `.env.booking-email.local`. This private file is ignored by Git and is not automatically loaded by Next.js. Copy its values into Vercel Production; use the identical scheduler secret in Supabase Vault later. The file and its secret must not be committed or copied into shared evidence.
