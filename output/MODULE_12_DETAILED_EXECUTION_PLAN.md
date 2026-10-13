# Robots Helper Module 12 Detailed Execution Plan

> **Current authentication requirement:** Horace withdrew mandatory platform 2FA. Approved active members can sign in with email/password or Google. The MFA removal migration has been applied and validated; Google sign-in was restored in commit `16f800c`. Earlier MFA steps remain historical plan context. See [`module12/MFA_REMOVAL_IMPLEMENTATION.md`](module12/MFA_REMOVAL_IMPLEMENTATION.md) and the current [phase-by-phase manual checklist](module12/PHASE_BY_PHASE_MANUAL_TESTING.md).

## Document Information

- **Builder:** Rommel
- **Module:** Module 12 - Final Full-System QA, Security, Accessibility, and Production Audit
- **Source specification:** `C:\Users\romme\Downloads\RH Team App Module 12.md`
- **Primary Admin:** Horace White
- **Plan purpose:** Reusable implementation, testing, evidence, and handoff guide for any future model or developer
- **Plan status:** Approved by Horace to proceed - Phase 0 readiness remains in progress
- **Last prepared:** October 9, 2026
- **Phase roadmap updated:** October 12, 2026

---

## Start Here - Module 12 in Manageable Phases

Module 12 checks the existing application, fixes demonstrated defects, and verifies the fixes. Implementation happens inside the relevant phase only after a problem has been reproduced. The phase numbers below match the detailed checklists and Master Phase Tracker later in this document.

### Phase Roadmap

| Phase | What we will do | What you will have at the end | Completion checkpoint |
|---|---|---|---|
| **0. Prepare for safe QA** | Confirm approval, role accounts, two organizations, the test environment, and safe integration destinations. | A readiness record showing which accounts and data we can use and which confirmations remain. | Required QA identities, environment, and integration safety are confirmed. |
| **1. Measure the starting state** | Run typecheck, lint, build, unit tests, and browser tests; investigate failures and unreliable test setup. | Baseline test totals and a defect list that separates application problems from test infrastructure problems. | Every failure is explained and recorded; cleanup is reliable and the build result is known. |
| **2. Verify security and access** | Test sign-in, sessions, 2FA, roles, Primary Admin protections, backend permissions, organization isolation, and secret handling. | Evidence of who can access each protected area, including denied direct requests. | No Critical or High security defect remains; backend and database boundaries hold. |
| **3. Verify administration** | Test people, teams, memberships, settings, invitations, and audit history. | Proof that administrative changes persist and update access correctly. | State survives refresh/re-login; history and audit records remain correct and protected. |
| **4. Verify communication and Read Aloud** | Test Chat, realtime notifications, private conversations, removed-member access, and Read Aloud for all required roles. | Multi-account communication results and a Read Aloud permission/interaction matrix. | Correct recipients receive updates; private content stays protected; Read Aloud follows permissions. |
| **5. Fix and verify meetings** | Reproduce stale/duplicate/inconsistent meeting states, trace their causes, fix confirmed defects, and test real Jitsi/JaaS sessions. | Documented meeting fixes with targeted tests and real multi-account retest evidence. | Meeting state is accurate; late joining and ending work; no stale or duplicate active meetings remain. |
| **6. Verify the client journey** | Test Cal.com booking, webhook security and duplicate handling, guest admission, CRM updates, and follow-ups. | Evidence of a complete booking-to-meeting-to-follow-up journey. | Guest completes the journey without an internal account; records, assignments, and timestamps are correct. |
| **7. Verify Google Drive** | Test attachments and saving long chat content as a native Google Doc, including routing, formatting, privacy, and authorization. | A verified QA document and evidence of secure upload/save/retrieval behavior. | Content and folder routing are correct; documents stay private; unauthorized access is denied. |
| **8. Verify usability and resilience** | Audit Dashboard, navigation, light/dark themes, low-vision and keyboard access, three viewport sizes, error states, PWA, and performance. | A browser/accessibility matrix and documented usability or performance findings. | No Critical or High usability/accessibility defect remains; critical information and workflows are usable. |
| **9. Verify the whole system again** | Run final quality checks and the complete automated suite, then perform the realistic browser journey across all integrations. | Final test totals and evidence that the modules work together after fixes. | Build, automated tests, and real-world journey pass; no Critical or High defect remains. |
| **10. Report and hand off** | Consolidate results, fixes, remaining risks, evidence, and production-readiness reasons for review. | The final Module 12 report with PASS/FAIL and Production Ready YES/NO. | Report is complete and ready for review; Horace's final approval fields remain blank for him. |

### Smaller Checkpoints Inside the Larger Phases

These checkpoints divide the work into focused sessions without changing the official phase numbering. Each checkpoint ends with its own results and evidence; the parent phase passes only when its full gate is satisfied.

| Phase | Checkpoints, in order |
|---|---|
| **0** | **0A:** approval and repository inventory. **0B:** accounts, organizations, and safe QA data. **0C:** integration access and readiness record. |
| **1** | **1A:** typecheck/lint/build. **1B:** unit and browser baseline. **1C:** investigate failures, repair confirmed test infrastructure defects, and record baseline results. |
| **2** | **2A:** authentication, sessions, and 2FA. **2B:** roles and Primary Admin protection. **2C:** direct backend access, RLS, and organization isolation. **2D:** secret exposure audit. |
| **3** | **3A:** people, teams, memberships, and access changes. **3B:** settings and invitations. **3C:** audit records and historical integrity. |
| **4** | **4A:** Chat behavior and privacy. **4B:** realtime delivery and notifications using separate accounts. **4C:** global Read Aloud roles, controls, and failure behavior. |
| **5** | **5A:** reproduce and trace the known meeting defects. **5B:** focused fixes with targeted and affected regression tests. **5C:** real multi-account Jitsi/JaaS lifecycle, late join, end, refresh, and re-login. |
| **6** | **6A:** Cal.com/webhook security, idempotency, cancellation, rescheduling, and timezones. **6B:** real guest booking, waiting room, admission, audio, and end. **6C:** CRM, assignment, follow-ups, and data integrity. |
| **7** | **7A:** attachment upload/retrieval and failure handling. **7B:** long-chat-to-native-Google-Doc content and routing. **7C:** privacy, role restrictions, organization isolation, duplicate saves, and audit records. |
| **8** | **8A:** Dashboard, navigation, persistence, and multi-tab behavior. **8B:** themes, low-vision, keyboard, touch targets, and 375/768/1440px layouts. **8C:** browser limitations, error handling, PWA, and performance. |
| **9** | **9A:** final automated, security, and isolation gates. **9B:** complete real browser journey. **9C:** reconcile open defects and the production-readiness decision. |
| **10** | **10A:** assemble the evidence-backed report. **10B:** Builder sign-off and review handoff, with Primary Admin approval left for Horace. |

### Dependencies and Work Rhythm

Follow **0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10**. Security comes before broader workflow testing; internal meeting behavior is verified before the client meeting journey; the final integrated run happens after all functional and usability fixes.

Within each phase, use: **inspect/test → record defect → focused fix → targeted retest → affected regression → browser confirmation where relevant → evidence update**. Fix defects in the phase that owns them rather than collecting unverified changes for the end. If a later phase reveals a regression in an earlier phase, reopen the affected checkpoint and retest it before final sign-off.

At each checkpoint, provide Rommel with:

- What was checked and the observed result.
- Defects found, severity, and any fixes made.
- Test totals and evidence locations.
- Remaining blockers and the next checkpoint.

Checkpoint updates provide visibility. They do not introduce a new approval requirement between every phase. Confirmations for QA identities, external actions, and production-data changes still follow the existing rules in this plan.

Use targeted tests during individual fixes. Keep the complete-suite gates at the initial baseline, after the major functional/security work, and at the final production-readiness check, as defined in Section 9.

### Model Recommendations to Save Usage

**Recommended approach:** use **GPT-6 Luna** for clear, repeatable QA tasks and evidence summaries, **GPT-6.1 Sol** for code investigation, security, and integration fixes, and **GPT-6 Astra** only when a difficult problem needs stronger analysis. These are project-specific recommendations based on the current [official model guidance](https://learn.chatgpt.com/docs/models), checked October 12, 2026. Availability depends on your account, client, and workspace settings.

The table recommends who should handle each checkpoint; it does not authorize automatic model switching or additional agents. Select the model in your client when starting the checkpoint.

| Phase | Suggested model and reasoning | How to keep usage focused |
|---|---|---|
| **0. Preparation** | **Luna — Low/Light** | Read the readiness record, check inventories, and organize outstanding confirmations. No complex code investigation is needed. |
| **1. Baseline** | **Luna — Low/Light** for command execution and totals; **Sol — Medium** for investigating failures | Use Luna to run the defined checks and record results. Switch to Sol when diagnosing application failures or changing test infrastructure. |
| **2. Security** | **Sol — High** for authorization/RLS analysis and fixes; Medium for routine checks | Give it one security boundary at a time, with the expected role matrix and denial evidence. Reserve Astra for unresolved, complex security findings. |
| **3. Administration** | **Sol — Medium** for lifecycle/access investigation and fixes; Luna for checklist execution | Keep people/teams, settings/invitations, and audit history as separate checkpoints. |
| **4. Communication** | **Sol — Medium** for realtime, privacy, and Read Aloud investigation; Luna for established browser checks | Increase to High only if message delivery, subscriptions, or permission behavior spans several parts of the application. |
| **5. Meeting defects** | **Sol — High** for reproduction analysis and fixes | Focus on timestamps, lifecycle state, duplicate creation, and end events. Use Luna for repeating a settled retest procedure. Escalate to Astra only if the cause remains unclear. |
| **6. Client journey** | **Sol — High** for webhook/idempotency and guest authorization defects; Medium for established workflows | Work through booking, guest meeting, and CRM checkpoints separately. Reuse dedicated QA records and the documented reproduction. |
| **7. Google Drive** | **Sol — Medium** for integration behavior; High for permission/routing security defects | Use Luna to compare expected content with the QA document and summarize evidence; keep credentials and permission changes with the code investigation. |
| **8. Usability** | **Luna — Medium** for repeatable viewport/theme checks and reporting; **Sol — Medium** for fixes | Escalate performance investigations to Sol High if they involve queries, bundles, or realtime subscriptions across files. |
| **9. Final regression** | **Luna — Low/Light** for running defined suites and collecting totals; **Sol — Medium/High** for evidence review and failures | Run the full gates once after fixes are stable. Use Sol to assess integrated results and unresolved risks. |
| **10. Final report** | **Luna — Low/Light** for drafting from recorded evidence; **Sol — Medium** for final consistency review | Draft from the phase records and defect log. Review the PASS/FAIL and readiness conclusions against actual evidence. Horace makes the final production decision. |

**If you want one model for the entire module:** choose **GPT-6.1 Sol**, start at Medium reasoning, and increase to High for the difficult parts of Phases 2, 5, and 6. If GPT-6.1 Sol is unavailable, GPT-6 Sol is a fallback when offered by your client. The Luna/Sol split above is the recommended approach when saving usage is the priority.

**When to use Astra:** after focused investigation still cannot explain the defect, or when conflicting evidence requires deeper analysis. Pass it the exact reproduction, relevant files, test output, and attempted fixes. Return to Luna or Sol once the cause and verification steps are clear. This is an escalation recommendation, not a required extra review for every phase.

### Additional Usage-Saving Practices

- Prefer **Standard speed** when saving usage matters. Faster modes can have higher usage charges; consult the [current pricing guidance](https://learn.chatgpt.com/docs/pricing) for your plan.
- Start with the effort shown above. Increase it for a demonstrated reasoning need rather than using Extra High, Max, or Ultra throughout the module. Higher effort can consume more tokens; see [model and reasoning guidance](https://learn.chatgpt.com/docs/models).
- Give each session one checkpoint or one reproducible defect, with a concrete expected result and relevant file paths.
- Save phase results and defect evidence before changing models. Include the current checkpoint, changed files, commands/results, and next action in the handoff so the next session can continue without repeating discovery.
- Run targeted and affected regression tests after a fix. Keep complete-suite runs at the three gates already defined in Section 9.
- Summarize large logs and preserve full output in evidence files. Avoid repeatedly sending the whole repository or unrelated logs.
- Keep all security and evidence requirements regardless of model choice. A stronger model's conclusion does not replace a real test result.

OpenAI identifies Luna as its most efficient model and Sol as a lower-cost option than Astra for complex work. See [official model-selection guidance](https://developers.openai.com/api/docs/guides/model-selection). Exact savings depend on context size, output, reasoning, retries, speed, and plan; API prices do not directly measure included Codex subscription usage. Check your usage dashboard rather than assuming a fixed percentage saving.

### Current Starting Point

The recorded status is **Phase 0: In progress — approval recorded**. The readiness record still lists missing QA role identities, two-organization confirmation, and safe integration/data arrangements. Those items must be resolved before execution begins. See `output/module12/PHASE_0_READINESS.md` for the specific outstanding confirmations.

This roadmap update is planning work. It does not mark a phase passed or supply new testing evidence. The repository currently contains application and test changes that must be preserved and reviewed during the baseline; their presence alone does not establish Module 12 completion.

---

## 1. Absolute Hard Stop

**This hard stop was cleared by Horace's explicit written approval on October 9, 2026.**

Planning and read-only inspection are allowed before approval. Anything that changes code, database records, permissions, integrations, bookings, meetings, or test data must wait.

Before starting Phase 1, record the approval here:

- **Module 11 approved by Horace:** [x] Yes
- **Approval date:** October 9, 2026
- **Approval evidence/location:** Horace's written approval message supplied by Rommel in the Codex project thread on October 9, 2026

Horace authorized Module 12 and directed that the known meeting-lifecycle defects be investigated, fixed, and retested. No unrelated new features may be introduced.

---

## 2. Objective

Module 12 is not a feature module. It is the final integrated audit of Modules 1 through 11.

The objective is to determine whether the complete Robots Helper application works correctly today as a secure, accessible, integrated production system.

The final outcome must explicitly state:

- `Overall Result: PASS / FAIL`
- `Production Ready: YES / NO`
- Every blocker preventing production readiness
- Every defect found, its severity, fix, evidence, and retest result

The final production decision remains with the Primary Admin even if the Module 12 report says PASS.

---

## 3. Rules for Any Model Continuing This Work

1. Read `AGENTS.md` before changing the project.
2. This project uses Next.js 16 with breaking changes. Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/` as required by `AGENTS.md`.
3. Read the complete Module 12 source specification before starting work.
4. Do not introduce planned new features.
5. Do not redesign established workflows for preference or style.
6. Only change behavior when a reproducible defect or security/accessibility problem has been demonstrated.
7. Preserve unrelated user changes in the working tree.
8. Never weaken authentication, RLS, authorization, lint rules, or tests just to obtain a passing result.
9. Do not use hard-coded email addresses as substitutes for database roles or permissions.
10. Use dedicated QA records whenever possible. Do not modify or delete real production records without Rommel's explicit approval.
11. Before external actions such as sending invitations, creating bookings, uploading Drive files, or starting meetings, confirm the intended QA accounts and data.
12. Never expose passwords, private keys, service-role credentials, access tokens, webhook secrets, or session values in reports or chat output.
13. Critical and High defects block PASS.
14. Every fix requires a targeted retest and affected-area regression test.
15. Do not state that something passed unless there is current evidence.

---

## 4. Current Known State Before Module 12

These are historical results from the Module 11 correction. They are context, not substitutes for the Module 12 baseline rerun.

### Module 11 verified state

- Horace White is the sole database-backed Primary Admin.
- Mike and Rommel are Administrators with `accessibility.read_aloud`.
- Primary Admin Read Aloud access is automatic.
- Administrators require the explicit permission.
- Team Leaders, Team Members, and Guests are denied.
- The authorization migration was manually applied successfully.
- The deployed RPC authorization matrix passed 8 of 8 scenarios.
- Focused Module 11 and contrast regression passed 112 of 112 tests.
- Responsive application-area browser coverage passed at 375px, 768px, and 1440px with zero browser errors.
- Complete regression passed 330 of 330 tests across 15 files.
- Typecheck, lint with zero warnings, and the production build passed.

### Known carried-forward defects

- Meeting pages showed stale meetings/calls as active after their scheduled time.
- Duplicate active internal meetings were visible.
- Meeting past/waiting/in-progress presentation was inconsistent.

Horace explicitly directed that these meeting-lifecycle defects be investigated, corrected, and retested during Module 12. They block a production-ready declaration until resolved and the complete final audit passes.

### Existing reports

- `output/pdf/MODULE_11_REVISED_COMPLETION_REPORT.pdf`
- `output/MODULE_11_GMAIL_REPORT.md`

Do not silently overwrite these historical reports.

---

## 5. Defect Severity

### Critical

Examples:

- Authentication bypass
- Cross-organization data exposure
- Private chat or client-data leak
- Exposed production secret
- Corrupted core data
- Application cannot perform its core purpose

**Rule:** Must be fixed before PASS. Stop broader testing if continued testing could expose or damage data.

### High

Examples:

- Core workflow is unusable
- Meetings cannot be joined or ended correctly
- Cal.com booking does not reach CRM/meeting workflow
- Primary Admin can be removed or demoted
- Google Drive creates public documents or routes to the wrong organization

**Rule:** Must be fixed before PASS.

### Medium

Important functional, accessibility, or usability problem with a practical workaround.

**Rule:** Fix where practical; otherwise document the risk, workaround, and approval decision.

### Low

Minor cosmetic or non-blocking issue that does not prevent normal operation.

**Rule:** May be deferred only when accurately documented.

---

## 6. Required Evidence for Every Defect

Create one record per defect with:

```text
ID:
Title:
Date found:
Phase:
Environment:
Account/role:
Viewport/browser:
Severity:
Preconditions:
Reproduction steps:
Expected result:
Actual result:
Security/data impact:
Evidence files:
Root cause:
Files or migrations changed:
Targeted test added or updated:
Retest result:
Affected regression result:
Final status: Open / Fixed / Deferred / Accepted Risk
```

Recommended defect IDs: `M12-001`, `M12-002`, and so on.

Recommended QA record prefix: `M12-QA-YYYYMMDD-...`.

Never include secrets or unredacted session information in screenshots or logs.

---

## 7. Test Accounts and Environments

Before testing, identify representative accounts for:

| Role | Required capability |
|---|---|
| Primary Admin | All protected Primary Admin capabilities |
| Administrator with special permissions | Read Aloud and other explicitly granted capabilities |
| Administrator without special permissions | Administrator baseline without special grants |
| Team Leader | Team-scoped leadership access |
| Team Member | Normal member access |
| Client/Guest | Meeting workflow only, no internal application account required |

Also prepare:

- Organization A for normal testing.
- Organization B for isolation attacks.
- A dedicated Cal.com QA booking identity.
- A dedicated Google Drive QA destination/folder.
- A controlled Jitsi/JaaS meeting test group.
- At least two simultaneous authenticated browser sessions.

Do not put account passwords or tokens into this plan.

---

## 8. Testing and Fix Loop

Use this loop for every defect:

1. Reproduce the problem consistently.
2. Capture the expected and actual result.
3. Classify severity.
4. Identify the smallest defensible root cause.
5. Add or update a targeted automated test where practical.
6. Apply the focused fix.
7. Run the targeted test.
8. Run the affected module's regression tests.
9. Perform a real-browser confirmation when the behavior is user-facing.
10. Record evidence and close or retain the defect.

Do not mix unrelated fixes in one checkpoint.

---

## 9. Cost-Controlled Test Strategy

Do not run every expensive test after every edit.

### After a small fix

- Run the specific test file.
- Run the related module's test group.
- Perform the relevant browser check.

### Run the complete suite only at these gates

1. Initial Module 12 baseline.
2. After the major functional and security phases are complete.
3. Final production-readiness gate.

### Core project commands

```bash
npm run typecheck
npm run lint
npm run build
npm test
npm run test:e2e
```

### Targeted examples

```bash
npx vitest run tests/policy/auth.test.ts
npx vitest run tests/policy/security.test.ts
npx vitest run tests/policy/chat.test.ts
npx vitest run tests/policy/team-meeting-flow.test.ts
npx vitest run tests/policy/client-meeting-flow.test.ts
npx vitest run tests/policy/module10-unit.test.ts
npx vitest run tests/policy/module11-unit.test.tsx tests/policy/module11-authorization.test.tsx
npx playwright test tests/e2e/auth-flow.spec.ts
npx playwright test tests/e2e/chat.spec.ts
npx playwright test tests/e2e/clients.spec.ts
npx playwright test tests/e2e/module11-read-aloud.spec.ts
npx playwright test tests/e2e/responsive.spec.ts
```

Exact commands may be adjusted after inspecting the current test configuration. Preserve the final command output as evidence.

---

# Execution Phases

## Phase 0 - Approval and Read-Only Preparation

### Objective

Confirm authorization to begin and prepare safe test identities, evidence folders, and integration access.

### Work

- [ ] Record Horace's explicit Module 11 approval.
- [ ] Read `AGENTS.md`.
- [ ] Read the full Module 12 source specification.
- [ ] Inspect current git status without discarding user changes.
- [ ] Confirm six representative roles/accounts.
- [ ] Confirm two organizations for isolation testing.
- [ ] Confirm Cal.com, Google Drive, Jitsi/JaaS, and Supabase access.
- [ ] Establish defect and evidence locations.
- [ ] Confirm which environment is safe for test records and external calls.

### Gate

- Module 11 approval is documented.
- Test accounts and integrations are available.
- No uncertainty exists about whether production data may be changed.

### Evidence

- Approval reference
- Account-role matrix without secrets
- Environment inventory
- Starting git status summary

---

## Phase 1 - Baseline, Build, and Test Infrastructure

### Objective

Produce a reliable starting measurement and repair test infrastructure defects before auditing product behavior.

### Work

- [ ] Run `npm run typecheck`.
- [ ] Run `npm run lint`.
- [ ] Run `npm run build`.
- [ ] Run `npm test` and record total/passed/failed/skipped.
- [ ] Run the existing Playwright suite in its supported environment.
- [ ] Investigate all initial failures.
- [ ] Repair the obsolete `client_follow_ups.org_id` cleanup reference.
- [ ] Re-evaluate the 13 recorded light-theme contrast failures.
- [ ] Confirm Module 11 database assertions after the applied migration.
- [ ] Check major pages for console errors and failed network requests.

### Gate

- Test cleanup works reliably.
- Every baseline failure has a defect ID and explanation.
- The production build result is known.
- No failure is dismissed without investigation.

### Evidence

- Typecheck output
- Lint totals
- Build output
- Vitest totals
- Playwright totals
- Baseline defect register

---

## Phase 2 - Authentication, Authorization, Primary Admin, and Organization Isolation

### Objective

Prove that identities, server authorization, RLS, organization boundaries, and secrets are secure.

### Authentication checks

- [ ] Google Sign-In.
- [ ] Email/password sign-in if enabled.
- [ ] Sign-out.
- [ ] Invalid and expired sessions.
- [ ] Protected routes.
- [ ] Disabled and restored users.
- [ ] Duplicate-account protection.
- [ ] Invitation acceptance, expiration, and revocation.
- [ ] Mandatory Administrator and Primary Admin 2FA.
- [ ] Expected Team Leader/Member 2FA behavior.

### Primary Admin checks

- [ ] Cannot be accidentally removed.
- [ ] Cannot be demoted by another Administrator.
- [ ] Retains required administrative privileges.
- [ ] Retains `accessibility.read_aloud`.
- [ ] Retains `chat.save_to_drive`.
- [ ] Can force sign-out where permitted.
- [ ] Protections persist after refresh and re-login.

### Role and direct-access checks

- [ ] Primary Admin.
- [ ] Administrator with permissions.
- [ ] Administrator without special permissions.
- [ ] Team Leader.
- [ ] Team Member.
- [ ] Guest/client.
- [ ] Direct URL entry for restricted routes.
- [ ] Direct API/server-action calls where practical.

### Organization isolation checks

Attempt Organization A to Organization B access for:

- [ ] Users and memberships.
- [ ] Teams.
- [ ] Chats and messages.
- [ ] Notifications.
- [ ] Clients and follow-ups.
- [ ] Meetings.
- [ ] Drive routing rules and saved-document records.
- [ ] Audit records.
- [ ] Permission records.

Test through UI, direct URL, server/API operations, and database/RLS paths where practical.

### Secret audit

- [ ] Google credentials remain server-side.
- [ ] Supabase service credentials remain server-side.
- [ ] JaaS credentials remain server-side.
- [ ] Cal.com webhook secrets remain server-side.
- [ ] No secrets appear in client JavaScript, HTML, network payloads, logs, or user-visible errors.

### Gate

- No Critical or High security defect remains.
- Cross-organization requests fail.
- Sensitive actions are protected by backend enforcement, not only hidden controls.

### Evidence

- Role matrix results
- Direct-access results
- RLS/API denial evidence
- Redacted network/bundle inspection evidence
- Primary Admin persistence evidence

---

## Phase 3 - People, Teams, Settings, Invitations, and Audit Logs

### Objective

Verify administrative data lifecycle, permissions, and historical integrity.

### People and teams

- [ ] Create person.
- [ ] Assign and change roles.
- [ ] Add one person to multiple teams.
- [ ] Assign Team Leader.
- [ ] Change explicit permissions.
- [ ] Disable and restore a user.
- [ ] Force sign-out.
- [ ] Create, rename, archive, and restore a team.
- [ ] Change team memberships and confirm access updates.
- [ ] Confirm historical records remain accurate after removal/archive.

### Settings and invitations

- [ ] Account settings.
- [ ] Theme.
- [ ] Notification settings.
- [ ] Meeting reminder preferences.
- [ ] Read Aloud settings.
- [ ] Administrative settings.
- [ ] Integration status.
- [ ] Invitation creation, acceptance, expiration, and revocation.
- [ ] Refresh and re-login persistence.

### Audit logs

Confirm audit information for applicable:

- [ ] Role changes.
- [ ] Permission changes.
- [ ] Disable/restore.
- [ ] Force sign-out.
- [ ] Invitations.
- [ ] Administrative settings.
- [ ] Google Doc saves.
- [ ] Other security-sensitive actions.
- [ ] Normal users cannot freely modify audit records.

### Gate

- Administrative state is correct after refresh and re-login.
- Membership changes update access correctly.
- Archived entities remain in historical context.
- Audit records are present and protected.

---

## Phase 4 - Chat, Notifications, and Module 11 Read Aloud

### Objective

Verify communications, realtime behavior, privacy, notifications, and Read Aloud across the integrated system.

### Chat

- [ ] One-to-one chat.
- [ ] Team chat.
- [ ] Realtime messages between separate accounts.
- [ ] Editing and deletion.
- [ ] Reactions.
- [ ] Attachments.
- [ ] Voice messages.
- [ ] Transcription where supported.
- [ ] Offline/queued behavior where implemented.
- [ ] Private-conversation security.
- [ ] Team member removed from a conversation/team.
- [ ] Deleted-message rules.

### Notifications

- [ ] Generation.
- [ ] Realtime delivery.
- [ ] Read/unread state.
- [ ] Navigation from notification.
- [ ] Meeting notifications.
- [ ] Follow-up notifications.
- [ ] Client activity notifications where applicable.
- [ ] Preferences.
- [ ] No unauthorized information disclosure.

### Read Aloud

Test across Chat, Dashboard, Meetings, CRM, Notifications, People, Teams, Settings, and other approved information-bearing areas.

- [ ] Primary Admin.
- [ ] Authorized Administrator.
- [ ] Administrator without permission.
- [ ] Team Leader.
- [ ] Team Member.
- [ ] Guest.
- [ ] Desktop hover.
- [ ] Desktop keyboard focus.
- [ ] Mobile tap.
- [ ] Speaking and Stop.
- [ ] Escape.
- [ ] Pause/resume if implemented.
- [ ] Switching between sections.
- [ ] SpeechSynthesis unavailable/failure.
- [ ] Unauthorized roles see zero controls.

### Gate

- Unauthorized users cannot access private conversations or Read Aloud.
- Removed members lose access correctly.
- Realtime messages and notifications reach the correct recipients.
- Existing Chat Read Aloud has not regressed.

---

## Phase 5 - Internal Meetings and Jitsi/JaaS

### Objective

Repair and verify the complete meeting lifecycle, including the known stale-meeting problem.

### Known defects to reproduce first

- [ ] Meetings/calls remain active after their scheduled end.
- [ ] Duplicate active internal meetings appear.
- [ ] Past, waiting, scheduled, and in-progress states are inconsistent.

Do not guess at the fix. Trace the meeting state source, timestamps, timezone conversion, scheduled duration, active participant/session state, and end-event behavior.

### Lifecycle checks

- [ ] Create an internal meeting.
- [ ] Confirm all intended members receive a notification.
- [ ] Two accounts join.
- [ ] A third member joins later while the meeting is still active.
- [ ] A member who missed the original notification joins from Chat or Internal Meetings.
- [ ] Joining remains allowed until the meeting is actually ended.
- [ ] Meeting ends for every participant.
- [ ] Rejoining after end is blocked or handled according to the intended workflow.
- [ ] Past meetings are marked correctly.
- [ ] Duplicate active meeting creation is prevented or handled safely.
- [ ] Refresh and re-login preserve correct state.

### Jitsi/JaaS checks

- [ ] Unique room.
- [ ] Waiting room.
- [ ] Authorized admission.
- [ ] Unauthorized admission blocked.
- [ ] Audio.
- [ ] Mute/unmute.
- [ ] Participant list.
- [ ] Meeting chat.
- [ ] Raise hand.
- [ ] Screen sharing.
- [ ] Leave meeting.
- [ ] End meeting.
- [ ] Correct duration.
- [ ] No camera requirement.
- [ ] Opens in a separate browser tab.
- [ ] Robots Helper remains available in the original tab.
- [ ] No unexpected five-minute cutoff.

### Gate

- No stale or duplicate active meetings.
- Notifications reach every intended member.
- Late joining works while active and stops after end.
- Real multi-account Jitsi/JaaS flow passes.

---

## Phase 6 - Cal.com, Client Guest Workflow, CRM, and Follow-Ups

### Objective

Verify the complete booking-to-meeting-to-follow-up workflow and CRM data integrity.

### Cal.com

- [ ] Booking creation and confirmation.
- [ ] Webhook signature/security.
- [ ] Duplicate webhook/idempotency.
- [ ] Cancellation.
- [ ] Rescheduling.
- [ ] Timezone handling.
- [ ] Conflict detection.
- [ ] Team and responsible-person assignment.
- [ ] Meeting link.
- [ ] Client record create/update.

### Real guest workflow

1. [ ] Client books through Cal.com.
2. [ ] Booking is received.
3. [ ] Client is created or matched.
4. [ ] Responsible team is assigned.
5. [ ] Meeting record is created.
6. [ ] Client receives meeting information.
7. [ ] Client opens the link without an internal account.
8. [ ] Client enters the waiting room.
9. [ ] Team sees the waiting client.
10. [ ] Authorized user admits the client.
11. [ ] Audio meeting works.
12. [ ] Meeting ends correctly.
13. [ ] CRM reflects the meeting.
14. [ ] Guest cannot access internal application routes.

### CRM and follow-ups

- [ ] One client per email.
- [ ] Client create/update.
- [ ] Pipeline stages and manual changes.
- [ ] Meeting history and activity.
- [ ] Outcomes and notes.
- [ ] Automatic and manual assignment.
- [ ] Manual reassignment.
- [ ] Overdue follow-ups.
- [ ] Completion and cancellation.
- [ ] Archive and restore.
- [ ] Correct responsible-owner/team logic.

### Gate

- No duplicate client, booking, meeting, or follow-up records.
- Guest completes the meeting journey without an internal account.
- Guest cannot enter internal application areas.
- CRM and follow-up state are accurate after refresh and re-login.

---

## Phase 7 - Google Drive Attachments and Module 10 Google Docs

### Objective

Verify secure file handling and the long-chat-to-native-Google-Doc workflow.

### Existing attachment functionality

- [ ] Upload.
- [ ] Storage.
- [ ] Retrieval.
- [ ] Permissions.
- [ ] Failed upload.
- [ ] Inaccessible file.
- [ ] Organization isolation.
- [ ] Server credentials never reach the browser.

### Module 10 test content

Create a long chat message containing:

- [ ] Title.
- [ ] Multiple paragraphs.
- [ ] Headings.
- [ ] Bullets.
- [ ] Numbered lists.
- [ ] Bold text.
- [ ] Special characters.

### Save to Google Drive checks

- [ ] Correct title.
- [ ] Special characters preserved.
- [ ] Correct organization/folder routing.
- [ ] Robots Helper routing.
- [ ] Uncategorized fallback.
- [ ] Optional footer.
- [ ] Private document.
- [ ] Native Google Doc.
- [ ] Formatting/content preserved.
- [ ] Original chat message unchanged.
- [ ] Drive link returned.
- [ ] Duplicate-save behavior.
- [ ] Audit record.
- [ ] Primary Admin.
- [ ] Authorized user.
- [ ] Unauthorized user.

### Security checks

- [ ] No private keys or access tokens in client output.
- [ ] No public/anyone permission.
- [ ] Correct organization folder.
- [ ] Correct inherited permissions.
- [ ] Cross-organization access blocked.

### Gate

- Generated document is a private native Google Doc.
- Correct content and routing are preserved.
- Unauthorized users and organizations cannot save or retrieve protected documents.

---

## Phase 8 - Dashboard, Navigation, Accessibility, Responsive UI, Themes, Errors, PWA, and Performance

### Objective

Verify production usability across the complete interface.

### Dashboard and navigation

- [ ] Dashboard data, empty states, overdue and upcoming items.
- [ ] Notification and follow-up information.
- [ ] Data updates and refresh.
- [ ] Every major navigation destination.
- [ ] Back/navigation behavior.
- [ ] Direct URL behavior.
- [ ] No dead ends or unauthorized screens.

### Viewports

- [ ] Desktop 1440px.
- [ ] Tablet 768px.
- [ ] Mobile 375px.
- [ ] No horizontal scrolling.
- [ ] No clipped or overlapping content.
- [ ] Dialogs remain accessible.
- [ ] Menus and navigation remain usable.

### Accessibility and themes

- [ ] Light mode.
- [ ] Dark mode.
- [ ] Strong text/background contrast.
- [ ] Large readable typography.
- [ ] Visible keyboard focus.
- [ ] 44 by 44 minimum touch targets.
- [ ] Clear borders.
- [ ] No color-only status indicators.
- [ ] Readable dialogs.
- [ ] Keyboard accessibility.
- [ ] Dense screens remain usable for significant low vision.

### Error handling

- [ ] Network interruption.
- [ ] Failed Drive operation.
- [ ] Invalid meeting.
- [ ] Expired invitation.
- [ ] Unauthorized action.
- [ ] Missing record.
- [ ] Invalid URL.
- [ ] Deleted or archived entity.
- [ ] Browser speech unavailable.
- [ ] Failed realtime subscription.
- [ ] No stack trace or secret exposure.

### Refresh, relogin, and multi-tab

- [ ] Chat and CRM.
- [ ] Dashboard and notifications.
- [ ] Application and Jitsi.
- [ ] Settings and permissions.
- [ ] Saved Google Docs.

### PWA

- [ ] Installability where supported.
- [ ] Application icon.
- [ ] Startup behavior.
- [ ] Responsive layout.
- [ ] Existing offline behavior.
- [ ] Reconnect behavior.

### Performance

- [ ] Obvious loading delays.
- [ ] Repeated requests.
- [ ] N+1 query patterns.
- [ ] Unnecessary rerenders.
- [ ] Duplicate realtime subscriptions.
- [ ] Large unnecessary client bundles.
- [ ] Blocking UI.
- [ ] Slow message loading.

### Gate

- No Critical or High accessibility/usability defect.
- No unreadable or inaccessible critical information.
- No important keyboard, mobile, or navigation blocker.
- Legitimate browser limitations are documented accurately.

---

## Phase 9 - Final Integrated Regression and Real-World Journey

### Objective

Prove that all modules work together after fixes.

### Final automated gates

- [ ] `npm run typecheck` passes.
- [ ] `npm run lint` passes or every allowed warning is documented.
- [ ] `npm run build` passes.
- [ ] `npm test` passes with totals recorded.
- [ ] `npm run test:e2e` passes with totals recorded.
- [ ] Security and role smoke tests pass.
- [ ] Organization isolation smoke tests pass.

### Required realistic browser journey

1. [ ] Primary Admin signs in.
2. [ ] Reviews Dashboard.
3. [ ] Client books through Cal.com.
4. [ ] Client appears in CRM.
5. [ ] Responsible team is assigned.
6. [ ] Notification appears.
7. [ ] Admin or team member opens client.
8. [ ] Client joins meeting.
9. [ ] Waiting room works.
10. [ ] Authorized person admits client.
11. [ ] Audio meeting works.
12. [ ] Meeting ends.
13. [ ] CRM updates.
14. [ ] Follow-up is created.
15. [ ] Admin uses Read Aloud.
16. [ ] Admin sends a long chat message.
17. [ ] Admin saves it to Google Drive.
18. [ ] Native private Google Doc is correct.
19. [ ] Drive link appears in Chat.
20. [ ] Audit trail reflects the action.
21. [ ] Refresh and relogin preserve expected state.

### Gate

- Production build passes.
- Complete automated suite passes.
- Real-world workflow passes.
- No Critical or High defect remains.
- Every remaining Medium or Low item is documented with its disposition.

---

## Phase 10 - Final Report and Primary Admin Review

### Required report contents

- Header with Builder, Module, Version, and Date.
- Overall Result: PASS or FAIL.
- Executive Summary.
- Full Audit Matrix using `Area | Result | Evidence`.
- Every defect found.
- Every fix completed.
- Retest results.
- Automated test totals.
- Manual/browser results.
- Security and RLS evidence.
- Organization-isolation evidence.
- Primary Admin protection evidence.
- Accessibility, keyboard, touch-target, contrast, theme, and viewport evidence.
- Supabase, Google Drive, Cal.com, Jitsi/JaaS, and other integration evidence.
- Performance findings.
- Real-world workflow evidence.
- `Production Ready: YES / NO` with reasons.
- Builder sign-off.
- Blank Primary Admin approval and date fields.

### Final approval fields

```text
Primary Admin Final Approval: __________________________
Date: __________________________
```

Do not fill these fields on Horace's behalf.

---

## 10. Master Phase Tracker

| Phase | Status | Result | Blockers | Evidence location |
|---|---|---|---|---|
| 0. Approval and preparation | Passed with documented exceptions | Automated QA authorized; disposable role/org fixtures available | Live integration identities/destinations unconfirmed | `output/module12/PHASE_0_READINESS.md` |
| 1. Baseline/build/test infrastructure | Passed | Initial typecheck, lint, production build and 330 baseline tests passed | Final checks recorded under Phase 9 | `output/module12/evidence/phase-1/` |
| 2. Security/auth/isolation | Passed with documented exceptions | SQL applied; five direct database cases and full policy suite pass | Real-account recovery and remaining live authorization scenarios need manual evidence | `output/module12/evidence/post-rollout/database-final-retest.txt` |
| 3. People/teams/settings/admin | Passed with documented exceptions | Restored schema 17/17; nine settings/invitation and 77 auth/role/team cases pass; People/Teams browser checks pass | Full real-user/settings/invitation UI acceptance remains manual | `output/module12/evidence/post-rollout/` |
| 4. Chat/notifications/Read Aloud | Passed with documented exceptions | Messaging/reactions/edit/delete/offline, notifications and Read Aloud role/area matrix pass | Actual speech/device usability and external file/voice checks remain manual | `output/module12/evidence/phase-9/` |
| 5. Meetings/Jitsi | Blocked | Creation/RLS verified; real concurrency/end-restart pass; current duplicate inventory clear (M12-010 closed) | M12-009: real provider/presence/end-failure and broader stale-state proof | `output/module12/evidence/post-rollout/` |
| 6. Cal.com/guest/CRM | Blocked | Webhook/guest/CRM targeted tests and follow-up browser reassignment pass | Real booking/guest journey not run | `output/module12/evidence/phase-6/` |
| 7. Google Drive/Module 10 | Blocked | Existing policy/component coverage included in regression | Safe live Drive destination absent; real uploads/voice not run | `output/module12/MANUAL_QA_CHECKLIST.md` |
| 8. UI/accessibility/responsive/performance | Blocked | 375/768/1440 light/dark route matrix, chat font/targets and header checks pass | Measured contrast, PWA, low-vision/device and performance evidence pending | `output/module12/evidence/phase-8/` |
| 9. Final integrated regression | Blocked | Full policy/unit 386/386 and selected browser 101/101 PASS; build/typecheck/lint/secret scan pass | Two excluded live uploads and required real-world journey remain | `output/module12/evidence/post-rollout/` |
| 10. Final report/review | Blocked | Current report/register reflect 17 findings, 16 fixed, 1 High open; post-rollout evidence reconciled; overall FAIL / Production Ready NO | M12-009; live/accessibility/performance gates, actual review and Primary Admin approval | `output/module12/PHASE_10_REVIEW.md` |

Allowed status values:

- `Not started`
- `In progress`
- `Blocked`
- `Failed`
- `Passed`
- `Passed with documented exceptions`

---

## 11. Final Test Totals Template

```text
Typecheck: PASS
Lint: PASS
Lint warnings: 0
Production build: PASS
Configured-secret static client scan: PASS (33 assets; 4 configured credentials)

Vitest total: 386
Vitest passed: 386
Vitest failed: 0 (post-rollout full rerun)
Vitest skipped: 0

Playwright selected total: 101
Playwright passed: 101 (post-rollout full selected run)
Playwright failed: 0
Playwright skipped: 0
Playwright excluded: 2 live file/voice uploads pending safe QA destination

Critical defects open: 0
High defects open: 1 (M12-009 real lifecycle/provider/stale-state proof)
Medium defects open: 0
Low defects open: 0

Real-world journey: NOT RUN (required gate incomplete)
Overall result: FAIL
Production Ready: NO
```

---

## 12. Handoff Prompt for a Different Model

Copy the following prompt when continuing with another model:

```text
Continue the Robots Helper Module 12 audit using:
output/MODULE_12_DETAILED_EXECUTION_PLAN.md

First read AGENTS.md, the complete plan, and the original Module 12 specification at:
C:\Users\romme\Downloads\RH Team App Module 12.md

Do not begin implementation or testing unless the plan records Horace's explicit Module 11 approval. Inspect the Master Phase Tracker and continue only from the first incomplete approved phase. Preserve existing user changes. Do not introduce new features. For every defect, reproduce it, classify severity, apply a focused fix, run targeted and affected regression tests, perform a browser retest when relevant, and record evidence. Never claim PASS without current evidence, and never expose credentials or secrets.

Before taking action, summarize:
1. The current approved phase.
2. Known blockers.
3. The exact tests or inspections you will perform.
4. Any external action or test data that requires Rommel's confirmation.
```

---

## 13. Definition of Done

Module 12 is ready for final review only when:

- All Modules 1 through 11 function together.
- No Critical or High defect remains.
- Authentication and organization isolation are secure.
- Primary Admin protections pass.
- Jitsi/JaaS works in a real multi-account test.
- Cal.com and the guest workflow pass.
- CRM and follow-ups remain accurate.
- Google Drive attachments and Module 10 pass securely.
- Module 11 Read Aloud passes for every role and required area.
- Responsive, low-vision, keyboard, contrast, and theme checks pass.
- Production build passes.
- Complete automated suite passes.
- Real-world end-to-end browser journey passes.
- Final report accurately lists all results and blockers.
- Horace makes the final production-approval decision.
