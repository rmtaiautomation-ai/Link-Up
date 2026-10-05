# Module 11 Execution Plan: Global Admin-Only Read Aloud / Text-to-Speech

This plan breaks down the implementation of Module 11 into structured, manageable phases based on the specification.

## Phase 1: Reusable Architecture & Core System
**Goal:** Build the foundation of the Read Aloud system without touching the rest of the application yet.
- **Analyze Existing Chat Code:** Review how the current Chat Read Aloud is implemented (speech engine, state management, UI).
- **Create `useReadAloud` Hook:** Extract the native `SpeechSynthesis` logic. It will manage states (`Idle`, `Speaking`, `Paused`, `Finished`) and provide functions to start/stop speech. Include feature detection for browser compatibility.
- **Create `ReadAloudProvider` (if necessary):** For global state management, ensuring only one speech instance runs at a time (starting one stops another).
- **Create `ReadAloudButton` Component:** Build the accessible UI control. It will handle the permissions check (only rendering for `primary_admin` or `administrator` with `accessibility.read_aloud`), styling (high contrast, 44x44px target, Light/Dark mode), and accessibility attributes.

## Phase 2: Security & Permissions Gate
**Goal:** Guarantee strict access control at the component level.
- **Database/Schema Updates:** Ensure the `accessibility.read_aloud` permission exists and is seeded if needed (protecting `primary_admin` access unconditionally).
- **Component-Level Gate:** Implement the logic inside `ReadAloudButton` to return `null` (not even a disabled button) if the user lacks authorization.
- **Unit Testing:** Write `tests/policy/module11-unit.test.ts` to strictly test the permission logic against all roles (Primary Admin, Admin + perm, Admin without perm, Team Leader, Team Member, Guest/Client).

## Phase 3: Visual Design & Accessibility
**Goal:** Ensure the control is perfectly integrated and accessible.
- **Styling:** Apply the required styling (accessible tooltip/text, clear focus states, correct sizing).
- **Responsive Behavior:** Ensure hover visibility on desktop and persistent/tappable visibility on mobile (without horizontal scrolling).
- **Keyboard Access:** Ensure it's fully navigable via `Tab`, activated via `Enter`/`Space`, and dismissible via `Escape`.

## Phase 4: Integration Across App Areas
**Goal:** Roll out the `ReadAloudButton` to all required sections.
- **Chats:** Replace the old Chat Read Aloud with the new reusable `ReadAloudButton`. Verify no regressions.
- **Dashboard:** Integrate into Smart Overview, Follow-Up info, and summary cards.
- **Meetings:** Integrate into meeting info, client info within meetings, and status details.
- **Client CRM:** Integrate into client info, pipeline, follow-ups, and meeting history.
- **Notifications:** Integrate into meaningful notification content.
- **People/Teams & Settings:** Integrate into relevant information cards and settings sections, avoiding clutter.

## Phase 5: Comprehensive Testing
**Goal:** Validate all requirements, responsiveness, and regressions.
- **Code Quality:** Run `npm run typecheck`, `npm run lint`, and `npm run build`. Fix any issues.
- **Responsive & Theme Tests:** Test on 1440px, 768px, and 375px viewports. Test in Light and Dark modes.
- **Real Interaction Tests:** End-to-end testing logged in as Primary Admin and as an unauthorized user (Negative Security Test).
- **Regression Tests:** Verify Modules 1-10 functionalities (Jitsi, Cal.com, Drive, Chat) remain intact.

## Phase 6: Documentation & Completion
**Goal:** Finalize the module.
- **Completion Report:** Draft the `MODULE-11-COMPLETION-REPORT.md` detailing the test matrix, security evidence, and accessibility checks for the Primary Admin's review.
