# Later Modules — the scope gate

Anything on this list is **out of scope for the module currently in progress**. If a request
arrives mid-build that matches an entry here, it gets written down here and built later — it does
not get quietly added to the current module.

Progress: **Module 1** (Foundation, Organization, Login) — done. **Module 2** (Dashboard) —
done, approved. **Module 3** (People & Teams) — done, approved 2026-09-07
(`docs/MODULE-3-COMPLETION-REPORT.md`). **Module 4** (Chat & Conversations) — built and
tested, pending Primary Admin approval (`MODULE-4-PLAN.md`,
`docs/MODULE-4-COMPLETION-REPORT.md`).

## Deferred features

| Feature | Notes captured so far |
|---|---|
| Dashboard (the dashboard itself, and its widgets) | Module 2 |
| 2FA enrolment UI, AAL2 step-up, recovery codes | Schema flag + role requirement exist in Module 1; the flow does not |
| Jitsi meetings, meeting lobby, meeting recording, client guest access | Module 4 spec §41 — still out |
| Cal.com scheduling | Module 4 spec §41 — still out |
| Client records, client pipeline | Module 4 spec §41 — still out |
| Notifications (the engine and the advanced system) | Module 4 spec §41. The `notifications` table exists from Module 2; the delivery engine does not |
| Google Drive integration | Module 4 spec §11/§41: Drive is the intended long-term home for chat attachments, but the folder-organisation system is a later module. Module 4's attachment architecture is built to stay compatible |
| Global search | Module 4 spec §41. Voice transcripts are stored partly so this is possible later (§19) |
| Follow-up system | — |
| Team invitations UI | Invited status exists in the schema; the UI does not. Module 3 spec §30 / Module 4 spec §41: invite-by-email + invite-link are a later module |
| Permanent team deletion | Module 3 spec §17: Primary-Admin-only, strong confirmation. Archive/restore only for now; `DELETE` is revoked DB-wide. Build when it can be done safely |
| Full admin settings screens | Module 4 spec §41 — still out |
| Complete realtime presence system | Module 4 spec §26: Chat stays compatible with the Modules 1–3 status model; the full presence system is refined later |
| PWA / offline app shell | Nothing blocks it (`app/manifest.ts` later). Note: Module 4 does build *chat* offline handling (spec §39) — that is not the same thing as making the whole app a PWA |
| Hosting / deployment | Deferred per Module 1 plan §1.6d — local only so far |

## Excluded by design — not deferred

These were **decided against**, not postponed. Do not build them later thinking they were simply
out of time.

| Thing | Why |
|---|---|
| Message threads / nested replies / a Reply action | Module 4 spec §1, §3, §14 — one chronological stream per conversation, deliberately |
| Read / Seen status ("Seen at 9:42 PM") | Module 4 spec §23 — Sent and Delivered only, deliberately |
| Extra team channels (General, Announcements, Projects, Random, AI Agent, Client Outreach) | Module 4 spec §28 — exactly one shared conversation per team |
| An "Edited" label on edited messages | Module 4 spec §20 — the message just shows its corrected version |
| "Message deleted" tombstones | Module 4 spec §21 — a deleted message disappears completely from the conversation |
| GIF search, stickers, a formatting toolbar | Module 4 spec §10 — keep the composer simple |
| Read Aloud as a team-wide feature | Module 4 spec §15 — it is an accessibility feature for the Primary Admin specifically, and must not exist in anyone else's interface |

## Notes for later

_(Add dated notes here when something is deferred mid-build, so the reason is not lost.)_

- **2026-09-04** — Module 3 defers **permanent team deletion** (spec §17) and the
  **invitation workflow** (spec §30). Archive/restore covers the normal "retire a team"
  need; `DELETE` stays revoked from every application role. The invitation workflow's
  future shapes (invite-by-email, invite-link) are compatible with Module 3's
  `org_members.status = 'invited'` and the `team_members` many-to-many.

- **2026-09-07** — Module 4 confirms **100 MB attachments are not reachable on the current
  plan**. Supabase's Free plan hard-caps a single upload at **50 MB** (1 GB total storage);
  the spec asks for 100 MB (§11). Module 4 builds the whole mechanism with the limit as a
  single constant, shipping at 50 MB, so raising it to 100 MB is a one-number change if
  Horace approves Supabase Pro (~$25/mo). Flagged for his decision in the completion report.

- **2026-09-08** — Rommel (Primary Admin) decided: **stay at Supabase's 50 MB free-plan
  cap for now** — no Pro upgrade at this time. And **Google Drive attachment storage stays
  deferred** — Module 4's Supabase Storage architecture (a `storage_path` column, not a
  baked-in public URL) already stays compatible with a future Drive migration, so nothing
  further to build for this now. Both items closed out of Module 4's open questions.

- **2026-09-07** — Module 4 uses **browser-native speech recognition** for voice transcripts
  and browser-native speech synthesis for Read Aloud. Documented API cost: **$0**. The
  trade-off is Chrome/Edge only; audio always remains playable regardless, and an
  untranscribable recording is a first-class state rather than a failure. Swapping in a paid
  transcription API later touches one module, not the schema.
