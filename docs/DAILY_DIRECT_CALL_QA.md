# Controlled Daily direct-call QA

Superseded for normal internal calling by `DAILY_INTERNAL_ROLLOUT.md`: the existing
org/token settings now select all internal calls/meetings after owner approval.
The pair-specific behavior below remains a fallback when normal tokens are off.

October 23, 2026. The first production audio check covered one exact group meeting.
A new chat call has a different UUID, so that original meeting allowlist does not
select it. This setting supports the owner's Mike/Rommel caller/callee test.

Set server-only `DAILY_QA_CALL_USER_IDS` to exactly two distinct user UUIDs separated
by a comma. `DAILY_BACKEND_ORG_ID` must match their organization. Existing Daily
credentials and `DAILY_CONFERENCE_TOKENS_ENABLED=true` are still needed. Existing
exact meeting IDs continue to work; this does not select other teams, instant
meetings, appointments or calls involving a third person.

Provider selection reads the actual meeting and call signal, requires call type,
same organization, host/caller agreement and that exact caller/callee pair in
either direction. Page and credential endpoint share this selection. Membership,
visibility, unanswered-callee restrictions and fresh token authorization remain
unchanged. A storage/configuration error does not silently choose another provider.

Authorized End applies the same pair selection before provider retirement. The
existing worker can discover at most twenty non-retired reserved call identities
for this pair, rechecks their identity and uses the existing bounded lifecycle
reconciliation. An oversized backlog requires review. No new SQL migration,
scheduled task activation or broad production rollout is included.

After deployment and setting the variable, keep both test accounts signed in.
Start a fresh chat call, verify incoming ringing, accept and deliberately join
audio on both sides. Check speech/mute and ending; then separately test decline
and caller cancellation. A real user ringing/answer result is still required;
the earlier arranged group meeting does not establish it. Keep the pair setting
until active calls have ended and provider retirement is confirmed, then remove
it and redeploy after QA. Its UUIDs are configuration identifiers, not secrets.

Validation: 222 focused local cases across twelve files, including selection in
both directions, excluded third parties/types/organizations, malformed settings,
current-token access, closure failure/retry and existing meeting lifecycle tests.
A read-only hosted PostgREST relationship query for worker discovery succeeds.
No additional media join or provider resource was created by these checks.
