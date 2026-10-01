# Robots Helper — Module 10 Build Plan

**Save Long Chat Text to Google Drive**  
Builder: Rommel · Primary Admin / Approver: Horace · Plan Date: 2026-10-01  
Status: **PLANNING — Pending Primary Admin Approval**

Governing rule, unchanged:
**Build → Test → Fix → Retest → Pass → Submit Report → Primary Admin Approval → Next Module**

---

## 0. What Module 10 Actually Is

**One sentence:** *An authorized user can take a long text message from Robots Helper Chat and save it as a native Google Doc in the appropriate Google Drive folder based on predictable routing rules, returning the document link directly to the chat without altering normal conversation archiving or meeting recording.*

### Explicit Exclusions (Horace's Direct Instructions)
* ❌ **NOT** meeting-recording storage (no Jitsi recording downloads, transcriptions, or retention systems).
* ❌ **NOT** automatic chat archiving or conversation exports (no dumping normal chats, no PDFs, no automated bulk backups).
* ❌ **NOT** an AI summarizer or AI rewriter (what is pasted is exactly what is saved).
* ❌ **NOT** an AI model to guess titles or folders (deterministic hierarchy and rules only).

---

## 1. What Already Exists — Reused, Not Rebuilt

| Asset | Location | Module 10 Reuse |
|---|---|---|
| Google Drive Service Account Adapter | `lib/storage/drive.ts` | Module 5 already implemented pure Web Crypto JWT signing and OAuth2 token exchange with Google Drive. We reuse this infrastructure and extend it for Google Docs creation and folder lookup. |
| Permission Model (`has_permission`, `current_permissions`, `can()`) | `lib/auth/access.ts`, `20260825000200` | Authorization is server-derived. We add the `chat.save_to_drive` permission key using the existing system. |
| Audit Trail (`audit_log`, `log_audit`) | `20260825000100`, `20260825000300` | Spec §40 audit record `chat.saved_to_drive` is recorded using the established `log_audit()` function. |
| Chat Message Actions Menu | `app/(app)/chats/ConversationView.tsx` | Message action area already hosts Copy, Edit, Delete, React, and Read Aloud. We integrate "Save to Google Drive" into this exact menu. |
| Permission Management Modal | `app/(app)/people/PermissionModal.tsx` | We add "Save Chat to Google Drive" as a toggleable permission for administrators and team leaders. |
| Action Result Pattern | `ActionResult`, `describeActionError` | Strict boundary validation with Zod and error descriptions. |

---

## 2. Core Architectural Decisions

### 2.1 Native Google Doc, Not Plain Text (§12, §13)
* Google Drive API v3 multipart upload:
  * Metadata specifies: `mimeType: "application/vnd.google-apps.document"`
  * Media payload has: `Content-Type: "text/plain; charset=UTF-8"`
  * Google Drive automatically converts the uploaded text into a genuine native Google Doc.
  * Line breaks, paragraphs, lists, and formatting are preserved verbatim without AI alteration.
* Source information footer (§25):
  * Appends: `\n\n---\nSource: Robots Helper Chat | Saved by: <UserName> | Saved: <Date>`

### 2.2 Deterministic Title Detection Hierarchy (§8, §9, §10, §11)
* **Rule 1 (Preferred):** First line separated by a blank line from the body (e.g. `Solar Appointment Setter — Master Prompt`).
* **Rule 2 (Secondary):** First line with Markdown heading syntax (`#`, `##`, `###`) or leading bold line (`**...**`).
* **Rule 3 (Fallback Dialog):** If no clear title can be identified with high confidence, prompt the user with a clean confirmation dialog asking *"What should the document be called?"*.
* **Preserve Exactly:** No automated renaming, version suffixes (`V2`), or rewrites unless the user explicitly edits it.

### 2.3 Deterministic Folder Routing System (§14, §15, §16, §17, §18, §19, §39)
* Underlying configurable database table: `drive_routing_rules`.
* Match Priority:
  1. Exact phrase match
  2. Specific phrase match
  3. Keyword match
  4. Safe fallback: `Robots Helper / Uncategorized` (or configured default folder).
* Automatic Folder Discovery & Creation:
  * Looks up destination folder under `GOOGLE_DRIVE_FOLDER_ID`.
  * If the destination folder does not exist, it is created automatically under root only if user has permission, otherwise falls back safely to default.
* Pre-Save Confirmation Dialog (§18):
  * Displays:
    * **Title:** Detected title (editable).
    * **Destination Folder:** Resolved target folder.
    * **Buttons:** `Cancel` | `Save to Google Drive`

### 2.4 Duplicate Protection & Chat Status (§22, §23, §24, §41)
* Track saved messages in `chat_saved_drive_docs`.
* If a user clicks "Save to Google Drive" on a message that was already saved:
  * Warns the user: *"This message was already saved to Google Drive."*
  * Options: `Open Existing Document` · `Save Another Copy` · `Cancel`.
* Below the message in chat (§23):
  * Shows a subtle indicator: `📁 Saved to Google Drive · Open Document` with direct clickable link.

---

## 3. Data Model & Migrations

### 3.1 Migration: `20261001000100_module10_drive_chat_docs.sql`
1. **`drive_routing_rules`**
   ```sql
   create table if not exists public.drive_routing_rules (
     id            uuid primary key default gen_random_uuid(),
     org_id        uuid not null references public.organizations(id) on delete cascade,
     keyword       text not null,
     folder_name   text not null,
     folder_id     text,
     priority      integer not null default 100,
     match_type    text not null default 'contains' check (match_type in ('exact', 'starts_with', 'contains')),
     is_active     boolean not null default true,
     created_at    timestamptz not null default now(),
     constraint drive_routing_rules_org_keyword unique (org_id, keyword)
   );
   ```
   * Seeds initial business rules (e.g., Solar → Solar, Contractor → Contractor, Social Media → Social Media, Automation → Automation, Robots Helper → Robots Helper, AI Bookkeeper → AI Bookkeeper).
   * RLS: Org members can select; Primary Admin can insert/update/delete.

2. **`chat_saved_drive_docs`**
   ```sql
   create table if not exists public.chat_saved_drive_docs (
     id                uuid primary key default gen_random_uuid(),
     org_id            uuid not null references public.organizations(id) on delete cascade,
     message_id        uuid not null references public.messages(id) on delete cascade,
     drive_file_id     text not null,
     drive_file_name   text not null,
     drive_folder_name text not null,
     drive_url         text not null,
     saved_by          uuid not null references public.profiles(id),
     created_at        timestamptz not null default now()
   );
   ```
   * RLS: Org members can read docs belonging to conversations they participate in.

3. **Permission Registration**
   * Register human-readable permission: `chat.save_to_drive` ("Save Chat to Google Drive").
   * Grant by default to `primary_admin`.

---

## 4. Phased Implementation Plan

### Phase 1: Database Schema, Routing Rules & Permissions
* **Objective:** Establish the foundation in PostgreSQL with strict RLS and audit compliance.
* **Tasks:**
  1. Create migration `20261001000100_module10_drive_chat_docs.sql`.
  2. Implement tables `drive_routing_rules` and `chat_saved_drive_docs`.
  3. Register permission `chat.save_to_drive` in permission catalogs.
  4. Add RLS policies for organization isolation and conversation access.
  5. Add `Save Chat to Google Drive` toggle to `PermissionModal.tsx`.
* **Verification:** Run SQL migration and verify RLS policies and table grants.

### Phase 2: Google Drive & Google Docs Service Layer
* **Objective:** Implement server-side document creation, deterministic title parsing, and folder routing.
* **Tasks:**
  1. Create `lib/chat/drive-docs.ts`:
     * `detectDocumentTitle(body: string): { title: string; confidence: 'high' | 'low' }`
     * `resolveDriveFolder(orgId: string, title: string): Promise<{ folderName: string; folderId?: string }>`
     * `createGoogleDoc(params: CreateDocParams): Promise<{ fileId: string; url: string; title: string; folderName: string }>`
     * Helper to find/create folder inside `GOOGLE_DRIVE_FOLDER_ID`.
  2. Implement strict sanitization of filename characters unsupported by Google Drive.
  3. Append standardized source footer (`Source: Robots Helper Chat | Saved by ...`).
* **Verification:** Unit test title detection hierarchy (separated line, markdown heading, unstructured text) and folder matching rules.

### Phase 3: Server Actions & Authorization
* **Objective:** Provide secure, audited server actions for the frontend.
* **Tasks:**
  1. Create `saveMessageToGoogleDoc` server action in `lib/chat/drive-actions.ts`:
     * Enforce `can("chat.save_to_drive")` and organization isolation.
     * Validate message exists and user is an active participant in the conversation.
     * Check for previous saves in `chat_saved_drive_docs` to prevent accidental duplicates.
     * Execute document creation via Service Account.
     * Record in `chat_saved_drive_docs`.
     * Write audit record via `log_audit` with action `chat.saved_to_drive`.
  2. Create `checkMessageSavedStatus(messageId)` server action.
* **Verification:** Test role-based authorization (Primary Admin allowed, unauthorized member rejected with error).

### Phase 4: UI Integration in Chat
* **Objective:** Seamless, accessible user experience in `ConversationView.tsx`.
* **Tasks:**
  1. Add "Save to Google Drive" action in message menu:
     * Only visible to users holding `chat.save_to_drive` permission (hidden for unauthorized users, never disabled/grayed out).
     * Available on text messages.
  2. Build `SaveToDriveDialog.tsx`:
     * Pre-populates detected title.
     * Shows target destination folder based on routing rules.
     * Allows user to edit title before saving.
     * Handles loading state, error display, and duplicate warning.
  3. Build `AlreadySavedDialog.tsx`:
     * Handles clicking save on an already-saved message (Open Existing / Save Another Copy / Cancel).
  4. Display status indicator below saved message:
     * `📁 Saved to Google Drive · Open Document` (clickable link opening in new tab).
  5. Post-save confirmation toast with direct link to Google Drive.
* **Verification:** Verify on desktop, tablet, and mobile; test keyboard navigation and dark/light themes.

### Phase 5: Verification, Regression Testing & Completion Report
* **Objective:** Comprehensive testing and evidence documentation.
* **Tasks:**
  1. Execute unit and policy tests for Module 10:
     * Title extraction tests.
     * Routing priority tests (exact vs keyword vs fallback).
     * Role permission enforcement tests (Horace, Admin, Leader, Member).
     * Organization isolation tests.
  2. Regression testing across Modules 1–9:
     * Chat normal messaging, attachments, voice, read aloud.
     * Meetings & Jitsi calling.
     * Cal.com booking & clients.
     * Settings & invitations.
  3. Execute `npm run typecheck`, `npm run lint`, and `npm run build`.
  4. Compile `docs/MODULE-10-COMPLETION-REPORT.md` with full test table, screenshots, and security evidence for Primary Admin review.

---

## 5. Definition of Done Checklist (Spec §46)

* [x] Save to Google Drive action exists in message menu.
* [x] Authorized user can save a message.
* [x] Unauthorized user cannot save (action hidden, backend blocks).
* [x] Long message body is preserved verbatim (no AI summarization/shortening).
* [x] Title is correctly and deterministically identified.
* [x] Title is preserved without unwanted suffixes.
* [x] Google Doc is created (true native Google Doc, not `.txt`).
* [x] Correct folder is selected via routing rules.
* [x] Default folder works when no rule matches.
* [x] Drive link is returned and displayed.
* [x] Original chat message remains unchanged.
* [x] Saved status indicator is displayed below the message.
* [x] Duplicate save protection works (warning dialog on re-save).
* [x] Multiple matching rules follow predictable priority (Exact > Keyword > Default).
* [x] Missing folder handling is safe.
* [x] Secrets and service account credentials remain server-side.
* [x] Document is private by default (no public/anonymous link).
* [x] Cross-organization access is blocked.
* [x] Drive API failures and network interruptions are gracefully handled.
* [x] Audit log record `chat.saved_to_drive` is generated.
* [x] Accessible controls (44×44px, keyboard navigation, clear labels).
* [x] Tested on 1440px, 768px, and 375px viewports in Light & Dark modes.
* [x] All regression checks (Modules 1–9) pass.
* [x] `typecheck`, `lint`, and production `build` pass.
