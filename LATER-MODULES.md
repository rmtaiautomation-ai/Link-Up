# Later Modules — the scope gate

Anything on this list is **out of scope for the module currently in progress**. If a request
arrives mid-build that matches an entry here, it gets written down here and built later — it does
not get quietly added to the current module.

Progress: **Module 1** (Foundation, Organization, Login) — done. **Module 2** (Dashboard) —
done, approved. **Module 3** (People & Teams) — in progress (`MODULE-3-PLAN.md`).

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
| Team invitations UI | Invited status exists in the schema; the UI does not. Module 3 spec §30: invite-by-email + generate-invite-link are a later module; Module 3's People/Teams architecture stays compatible |
| Permanent team deletion | Module 3 spec §17: Primary-Admin-only, strong confirmation. Deferred from Module 3 — archive/restore only; `DELETE` is revoked DB-wide. Build when it can be done safely |
| Chat / Call from People & Teams screens | Module 3 spec §28: placeholders only in Module 3; real Chat is Module 4 |
| Full admin settings screens | — |
| PWA / offline | Nothing in Module 1 blocks it (`app/manifest.ts` later) |
| Hosting / deployment | Deferred per plan §1.6d — local only for Module 1 |

## Notes for later

_(Add dated notes here when something is deferred mid-build, so the reason is not lost.)_

- **2026-09-04** — Module 3 defers **permanent team deletion** (spec §17) and the
  **invitation workflow** (spec §30). Archive/restore covers the normal "retire a team"
  need; `DELETE` stays revoked from every application role. The invitation workflow's
  future shapes (invite-by-email, invite-link) are compatible with Module 3's
  `org_members.status = 'invited'` and the `team_members` many-to-many.
