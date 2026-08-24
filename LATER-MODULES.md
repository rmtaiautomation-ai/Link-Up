# Later Modules — the scope gate

Anything on this list is **out of scope for Module 1** (plan §8, spec Section 18). If a request
arrives mid-build that matches an entry here, it gets written down here and built later — it does
not get quietly added to Module 1.

## Deferred features

| Feature | Notes captured so far |
|---|---|
| Dashboard (the dashboard itself, and its widgets) | Module 2 |
| Chat, message reactions | — |
| Voice messages, voice transcription | — |
| Read Aloud (TTS) interface | Permission key `accessibility.read_aloud` exists in Module 1; the interface does not |
| 2FA enrolment UI, AAL2 step-up, recovery codes | Schema flag + role requirement exist in Module 1; the flow does not |
| Jitsi meetings, meeting recording | — |
| Cal.com scheduling | — |
| Client records, client pipeline | — |
| Notifications | — |
| Google Drive integration | — |
| Global search | — |
| Follow-up system | — |
| Team invitations UI | Invited status exists in the schema; the UI does not |
| Full admin settings screens | — |
| PWA / offline | Nothing in Module 1 blocks it (`app/manifest.ts` later) |
| Hosting / deployment | Deferred per plan §1.6d — local only for Module 1 |

## Notes for later

_(Add dated notes here when something is deferred mid-build, so the reason is not lost.)_
