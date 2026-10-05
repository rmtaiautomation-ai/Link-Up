# Robots Helper — Module 11

**Global Admin-Only Read Aloud / Text-to-Speech**

**Builder:** Rommel  
**Module:** Module 11 — Global Admin-Only Read Aloud  
**Status:** New module  
**Depends on:** Modules 1–10  
**Primary Admin:** Horace  
**Rule:** Do not proceed to Module 12 until Primary Admin approves Module 11.

---

## 1. PURPOSE
Expand the existing Read Aloud function currently available in Chat so that the Primary Admin and authorized Administrators can use the same function throughout the Robots Helper application.

The goal is to create **one reusable Read Aloud system**, rather than separate custom implementations for each page.

The feature must remain:
- Admin-only
- High-contrast
- Simple
- Accessible for low vision
- Responsive on desktop, tablet, and mobile
- Available wherever important readable information is displayed
- Hidden completely from unauthorized users

Do not create a separate Read Aloud implementation for every page. Build one reusable component/hook/service and apply it throughout the application.

## 2. AUTHORIZATION
Read Aloud is an administrative accessibility feature.

**Authorized users**
The control may be used by:
- `primary_admin`
- `administrator`

provided the user's effective permissions include: `accessibility.read_aloud`
The Primary Admin must always retain access.

**Unauthorized users**
The following must not see the Read Aloud control at all:
- Team Leaders
- Team Members
- Clients/guest users
- Anyone without `accessibility.read_aloud`

Do **not** display a disabled or grayed-out Read Aloud button to unauthorized users.
The control should not merely be visually hidden with CSS. It should not be rendered into the interface for unauthorized users.

## 3. USE THE EXISTING CHAT READ ALOUD SYSTEM
The existing Chat Read Aloud function is the starting point. Do not create a second unrelated speech system.

Refactor the existing implementation into a reusable system such as:
- `ReadAloudButton`
- `useReadAloud()`
- `ReadAloudProvider`

The exact component names are up to Rommel, but the architecture must support reuse across the application.
The same underlying speech engine should be used everywhere. Prefer the browser's native: `SpeechSynthesis API`.
No external paid TTS service is required for Module 11. No generated audio files should be stored. No speech audio should be uploaded to Google Drive or Supabase.

## 4. CORE USER EXPERIENCE
When an authorized Administrator encounters an important information card or section, the Read Aloud control should be available without cluttering the interface.

**Desktop**
The Read Aloud control should normally appear when the user:
- hovers over the relevant card/section, or
- tabs/focuses into the relevant section
The control should remain easy to discover for a low-vision user.

**Tablet/mobile**
Because hover is unavailable or unreliable:
- The control must be directly tappable.
- It must not depend on hover.
- Touch target should be at least 44 × 44 px.

**Keyboard**
The feature must work with keyboard navigation. The Read Aloud control must:
- receive keyboard focus
- have a clear focus state
- activate with Enter/Space
- allow Escape to stop/close where appropriate

## 5. WHAT SHOULD BE READ
The control should read the meaningful textual contents of the selected card or section.

**Dashboard card**
If the card contains: Follow-Ups (3 overdue, 5 due today, 2 upcoming)
Read Aloud should read the entire meaningful card contents in logical order.

**Meeting section**
For a meeting section: (Client: ABC Roofing, Date: October 10, Time: 2:00 PM, Responsible Team: Solar, Status: Scheduled)
Read the complete meeting information.

**Client/CRM section**
Read the relevant client information displayed in the section.

**Notification**
Read the notification's meaningful message and relevant identifying information.

**People/Teams**
Read the relevant person's or team's information.

**Settings**
Read the meaningful textual information in the selected settings section.
Do not read irrelevant interface controls such as: "Click here", duplicate button labels, hidden accessibility text, decorative icons, implementation/debugging text.
The speech should sound natural and correspond to what the user visually sees.

## 6. REQUIRED APP AREAS
Implement Read Aloud throughout the important information-bearing portions of Robots Helper. At minimum test and support:

**Dashboard**
- Smart Overview
- Follow-Up information
- important dashboard cards
- relevant summary cards
- other major information cards

**Chats**
Keep the existing message Read Aloud functionality. Refactor it to use the new global reusable system. Do not break any existing Chat Read Aloud behavior.

**Meetings**
Read: meeting information, meeting details, client information shown in the meeting area, relevant meeting status/details.
Do not add Read Aloud to the Jitsi audio controls themselves.

**Client CRM**
Read: client information, pipeline information, follow-up information, important client activity/details, meeting history where displayed.

**Notifications**
Read the meaningful notification contents.

**People**
Read important person information and relevant details.

**Teams**
Read relevant team information and displayed team details.

**Settings**
Read important settings sections where meaningful text is displayed. Do not clutter every tiny control with a Read Aloud button. Use judgment to apply the control to information-bearing cards and sections, not every individual label.

## 7. VISUAL DESIGN
The Read Aloud control should fit the existing Robots Helper visual system. Remember the application's accessibility requirements:
- Blackest black: `#000000`
- Whitest white: `#FFFFFF`

Maintain: strong contrast, clear borders, readable typography, large enough touch targets, light mode support, dark mode support.
The control should be visually noticeable to the Primary Admin without making the application cluttered. A simple icon such as a speaker/read-aloud icon is acceptable.
Use an accessible text label or accessible tooltip such as: `Read Aloud`. Do not rely solely on an icon.

## 8. SPEECH STATES
The reusable system should support clear states. At minimum:
- **Idle**: `Read Aloud`
- **Speaking**: `Stop` or an equivalent clear state.
- **Paused**: Where supported: `Resume`
- **Finished**: Return to: `Read Aloud`

The user must always have an easy way to stop speech. Starting speech for another section should stop the previous Read Aloud operation rather than allowing multiple speech streams to overlap.

## 9. SPEECH SETTINGS
Reuse existing Administrator Read Aloud settings where they already exist.
If the current application already has: voice, speed, volume, pause/resume, stop
do not break them. A separate complicated settings system is not required for Module 11. Do not unnecessarily expand the module beyond the global Read Aloud feature.

## 10. MOBILE BEHAVIOR
On a 375px mobile viewport:
- Read Aloud must remain usable.
- No hover-only interaction.
- Button must be tappable.
- Minimum touch target: 44 × 44 px.
- It must not cause horizontal scrolling.
- It must not cover important card information.
- Modal/dialog behavior, if used, must remain accessible.

## 11. ACCESSIBILITY REQUIREMENTS
The Read Aloud feature itself must satisfy accessibility requirements.
Required: keyboard accessible, visible keyboard focus, minimum 44 × 44px touch target, high contrast, meaningful accessible name, works in light mode, works in dark mode, works on mobile, does not depend exclusively on hover, does not rely on color alone to communicate state.
The control must be accessible to the Primary Admin without requiring precise mouse movements.

## 12. PERMISSION SECURITY
Use the existing permission architecture.
Permission: `accessibility.read_aloud`
The implementation must respect the effective role and permission. Test at least:
- Primary Admin: Must have access.
- Administrator with permission: Must have access.
- Administrator without permission: Must not see the control.
- Team Leader: Must not see the control.
- Team Member: Must not see the control.
- Guest/client: Must not see the control.

## 13. PRIMARY ADMIN PROTECTION
The Primary Admin must retain Read Aloud access. Do not make the feature dependent on a manually seeded permission that could accidentally remove Primary Admin access. Follow the same protection principle already established in Module 10.

## 14. NO DATA STORAGE
Module 11 must not create unnecessary stored data. Do not:
- save generated audio
- upload speech audio
- save TTS files
- create Google Drive files
- store message copies
- store client information elsewhere
Read Aloud is an accessibility presentation function.

## 15. PERFORMANCE
Read Aloud should not noticeably slow down: Dashboard, Chat, Meetings, CRM, Notifications, People, Teams, Settings.
Do not load a large external library when the native browser SpeechSynthesis API is sufficient. Do not initialize unnecessary speech functionality for users who are not authorized to use it.

## 16. BROWSER BEHAVIOR
Use feature detection for browsers where SpeechSynthesis may behave differently. The application must fail gracefully rather than crashing if speech synthesis is unavailable.
For example, if speech is unavailable: `Read Aloud unavailable in this browser.` or another clear accessible message may be used. Do not allow a browser speech failure to break the page.

## 17. DO NOT MODIFY EXISTING BUSINESS FUNCTIONS
Module 11 is an accessibility feature. Do not change: CRM workflow, Cal.com, Jitsi, Google Drive, Chat permissions, Teams, notifications, client booking, pipeline behavior, user roles — except where necessary to integrate the reusable Read Aloud permission/component.

## 18. TEST REQUIREMENTS
Rommel must actually test the feature, not merely verify that the component compiles.
- **Permission tests**: Admin PASS, Admin+Perm PASS, Admin-no-perm hidden, Team Leader hidden, Team Member hidden, Client/guest hidden
- **Chat tests**: Verify the existing Chat Read Aloud function still works after refactoring.
- **Dashboard tests**: Verify multiple dashboard cards can be read.
- **Meeting tests**: Verify meeting information can be read.
- **CRM tests**: Verify client and follow-up sections can be read.
- **Notifications**: Verify notification content can be read.
- **People/Teams**: Verify relevant information can be read.
- **Settings**: Verify important settings information can be read.

## 19. RESPONSIVE TESTS
Test: 1440 × desktop, 768 × tablet, 375 × mobile
Verify: no clipping, no horizontal scrolling, no overlapping, correct touch targets, hover behavior on desktop, tap behavior on mobile, keyboard access, focus visibility.

## 20. LIGHT/DARK MODE TESTS
Test every major Read Aloud location in Light mode and Dark mode.
Verify: icon contrast, text contrast, focus state, hover state, speaking state, stop state.

## 21. REAL INTERACTION TEST
Rommel must perform actual end-to-end interaction testing. (e.g., sign in as Primary Admin, test Dashboard, Meetings, Client record, Notifications, People/Teams, Settings, Chat).

## 22. NEGATIVE SECURITY TEST
Rommel must specifically test that an unauthorized user does not receive the control. This must be tested at the actual rendered UI level. Unauthorized users must not see a disabled Read Aloud button.
Correct result: `No Read Aloud control rendered.`
Not: `Read Aloud [disabled]`

## 23. REGRESSION TESTING
Before declaring Module 11 complete, rerun the appropriate regression suite for Modules 1–10.

## 24. CODE QUALITY
Required before completion: `npm run typecheck`, `npm run lint`, `npm run build`. All must pass. Do not disable important ESLint or TypeScript protections merely to make Module 11 pass.

## 25. REQUIRED UNIT TESTS
Create an appropriate Module 11 test suite (e.g., `tests/policy/module11-unit.test.ts`). Must cover: permission logic, Primary Admin access, Administrator access, unauthorized roles, `accessibility.read_aloud`, reusable component behavior, speech state transitions, stop behavior, unavailable SpeechSynthesis handling, mobile/desktop rendering logic where practical.

## 26. REQUIRED COMPLETION REPORT
Submit a Module 11 completion report containing:
Header, Overall Result (PASS / FAIL), Executive Summary, Requirements/Test Matrix, Problems Found, Fixes Completed, Retest Results, Security Evidence, Accessibility Evidence, Builder Sign-Off, Primary Admin Review.

## 27. HARD STOP RULE
Do not proceed to Module 12 until Primary Admin has explicitly reviewed and approved Module 11.
Module 11 acceptance criteria: The existing Chat Read Aloud works, the same reusable Read Aloud system works across the major information-bearing areas of Robots Helper, only authorized Administrators can see/use it, unauthorized users do not see it at all, desktop hover/focus and mobile tap interactions work, accessibility requirements pass, no existing modules regress, and all required tests/build checks pass.

**One important implementation instruction for Rommel**: Do not create separate Read Aloud code for Dashboard, Meetings, CRM, Notifications, People, Teams, and Settings. Build the reusable Read Aloud system first, then integrate that same component into each appropriate information card/section.
