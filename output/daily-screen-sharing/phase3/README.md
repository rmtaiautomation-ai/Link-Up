# Chat attachment auto-refresh — Phase 3

October 27, 2026, Asia/Manila. Implemented and verified locally; not deployed.
This is separate from the optional screen-sharing implementation in Phases 1–2.

## Findings and change

The receiver initially receives a `messages` INSERT with empty attachment/voice
data. The media row is persisted separately, and the old view depended on one
best-effort client `message-media-ready` broadcast for hydration. A missed hint
or early read can therefore leave just a filename/empty voice entry until reload.
This code path is consistent with the owner's observation; no exact production
event trace was captured to attribute that particular occurrence to one lost event.

The old URL-fetch cache also marked paths fetched before the request succeeded;
a rejected or incomplete response could leave a link unavailable for that mount.

The new media hooks:

- Coalesce refresh hints and allow only one conversation read in flight.
- Re-read after message INSERT and metadata-ready hints, with short batched
  follow-ups for separately committed metadata. Payloads provide no trusted file
  content: data still comes from the existing authenticated server action/RLS query.
- Recover on realtime subscription/reconnect, focus, visibility return and online
  events. A 30-second recovery check runs only while visible and online to cover
  notifications missed entirely. These reads query application metadata; they do
  not download files or refresh Google OAuth credentials.
- Merge media into existing messages while preserving newer local text, edits,
  delivery/reaction state, saved-document state and optimistic sends. Deletion
  markers prevent a delayed response from restoring a removed message.
- Ignore obsolete conversation responses and cancel timers/listeners on unmount.
- Cache only successful attachment URLs. Missing/failed links retry twice with
  delays; a later focus/online event can retry again. Successful paths remain
  batched/cached rather than fetched again after every text edit.

Direct and team chats share this implementation. Existing attachment cards remain
download/open links; no new image-preview or file-sharing feature was introduced.
Text-to-Drive actions, storage uploads, private streaming authorization, schema,
credentials, Daily meetings and cleanup scheduling were not changed.

## Verification

See [results summary](results-summary.json) for exact affected test counts and
source hashes. Local tests cover delayed metadata, lost hints, direct/team receiver
updates, reconnect, duplicate event bursts, in-flight races, deletion, stale chat
responses, hidden/offline recovery, link retries, voice metadata and existing
upload/private-stream authorization behavior. OAuth tests in this run use mocked
transport; they do not establish that saved real Google credentials are valid.

[Two-window Chromium acceptance](browser-receiver.json) mounts the actual
ConversationView and media hooks in two separate browser contexts. Server actions,
realtime and storage are simulated. A generated JPG is sent from the sender;
metadata is delayed 700 ms after message INSERT and the ready broadcast is
deliberately dropped. The receiver obtains the link and opens the same JPG bytes
with **zero page reloads**. No production messages, actual Drive requests or Daily
media were created. [Receiver capture](receiver-auto-update.png).

Scoped ESLint, TypeScript and production build passed. Initial local hook checks
exposed two fake-timer setup errors and a ref-in-render lint issue; those were
corrected and rerun. Initial/final raw logs remain in ignored
`test-results/daily-screen-sharing/phase3/`.

## Scope and remaining evidence

The prior real Drive OAuth-dependent failure and three browser file/voice/OAuth
failures retain their original recorded status. This phase fixes and tests the
client synchronization path; it does not claim to repair Google OAuth, rerun those
real-provider failures successfully, or verify production receiver behavior before
deployment. Text-to-document saving remains owner-confirmed in its earlier scope.

Phase 4 remains live Daily screen-delivery/browser verification and report updates.
Phase 5 remains the approved release and production confirmation. No SQL migration,
new environment setting, billing change, push or deployment was performed here.
The Module 12 production-audit approval status remains unchanged.
