# RH Team App Module 8
## Client Records, Pipeline & Follow-Ups

Rommel,
I have officially approved Module 7 — Cal.com Client Booking & Guest Meeting Workflow as Primary Admin.

We are now moving to:
**Module 8 — Client Records, Pipeline & Follow-Ups**

The development rule remains:
Build → Test → Fix → Retest → Pass → Submit Report → Primary Admin Approval → Next Module

Do not begin Module 9 until Module 8 has passed all required tests and I have approved it.

The purpose of this module is to turn the client information already coming from Cal.com into a simple, useful client record and follow-up system.
Do not turn this into a large CRM.

The goal is:
Know who the client is, where they are in the process, what happened in the meeting, who owns the follow-up, and what needs to happen next.

---

### 1. Client Record
Every client should have one permanent client record inside Robots Helper.
A client can have multiple meetings/bookings without creating duplicate client records.

The client record should include, at minimum:
* Client name
* Company
* Email
* Phone, only if provided and needed
* Responsible team
* Current pipeline stage
* Meeting history
* Follow-up tasks
* Client outcome
* Internal notes
* Created date
* Last activity
* Active/Archived status

Do not require fields that we have not requested.

### 2. One Client Record Per Client
Use a reliable identifier such as the client's email when available.
A second booking from the same client should attach to the existing client record rather than create a second unrelated client.
Example:
ABC Construction — John Smith
Meetings:
* Sept 18
* Sept 24
* Oct 2
All belong to the same client record.
Do not use company name alone as the unique identifier.

### 3. Client List
Create a simple Clients view.
It should show useful information without becoming cluttered.
Example:
ABC Construction | John Smith | Solar Appointment Setting | Follow-Up
XYZ Roofing | Mary Jones | Contractor Appointment Setting | Proposal
The user should be able to select a client to open the full client record.

### 4. Where Clients Appear
Do not add another item to the primary five-item navigation.
The primary navigation remains: Dashboard | Chats | Meetings | Notifications | Settings
Clients should be accessible from the Meetings area, as we previously decided.
For example:
Meetings
→ Upcoming Meetings
→ Clients
This keeps the main navigation clean.

### 5. Client Pipeline
Implement the pipeline we already approved:
* New Booking
* Meeting Scheduled
* Meeting Completed
* Follow-Up
* Proposal
* Won / Lost

Keep it simple. Do not add ten additional pipeline stages.

### 6. Automatic Pipeline Movement
The pipeline should move automatically when the appropriate event occurs.
Examples:
* Cal.com booking created -> New Booking
* Meeting is scheduled -> Meeting Scheduled
* Meeting ends -> Meeting Completed
* Follow-up is created -> Follow-Up
* Proposal stage is manually selected -> Proposal
* Final outcome -> Won or Lost
Manual authorized changes must remain possible.

### 7. Manual Pipeline Changes
Authorized users must be able to manually change the pipeline stage.
Example: Current Stage: Meeting Completed | Change Stage ▼ | New Booking, Meeting Scheduled, Meeting Completed, Follow-Up, Proposal, Won, Lost
Do not allow ordinary Team Members to change client pipeline information unless they have an appropriate permission.

### 8. Client Outcome
Client outcome is separate from the pipeline.
Use the eight outcomes we already approved:
* Interested
* Proposal / Quote Needed
* Proposal Sent
* Follow-Up Needed
* Another Meeting
* Won
* Lost
* Not a Fit
Do not mix these with task status.

### 9. Follow-Up Task
A client can have one or more follow-up tasks.
Each task should contain:
* Task title
* Client
* Assigned person
* Due date
* Status
* Notes
* Created date
* Completed date, when applicable

### 10. Follow-Up Status
Use exactly these four statuses:
* Not Started
* In Progress
* Completed
* Cancelled
Do not add unnecessary statuses.

### 11. Automatic Assignment
Follow-up ownership should initially be assigned automatically based on the responsible person/team associated with the client meeting.
However, an authorized user must be able to change the assignee.
The behavior we approved is: Automatic assignment + manual reassignment

### 12. Reassign Follow-Up
An authorized user can select: Assigned To and choose another Robots Helper member.
Changing the assignee must not create a duplicate follow-up.

### 13. Follow-Up Date
Every active follow-up should have a due date.
The user should be able to change the date.
Do not create an unnecessarily complicated scheduling interface.

### 14. Dashboard Follow-Ups
The existing Dashboard Active Client Follow-Ups section must now use the real client/follow-up data.
Show the most important active items.
Examples:
ABC Construction | Proposal Needed | Due Today
XYZ Roofing | Follow-Up | Due Tomorrow
Do not show every historical task on the Dashboard.

### 15. Follow-Up Notifications
Use the existing Module 5 notification system.
Notifications should occur when appropriate, for example: Follow-up due soon, Follow-up due today, Follow-up overdue.
Do not create a second notification system.

### 16. User Reminder Preferences
Respect the per-user reminder preferences we already established.
A user may eventually choose things such as: 60 minutes before, 30 minutes before, 15 minutes before, 5 minutes before, At the scheduled time.
The existing default can remain: 30 minutes + 5 minutes.
Do not hard-code the user to one reminder time.

### 17. Overdue Follow-Ups
An incomplete follow-up whose due date has passed should be identified as: Overdue.
Do not silently mark it completed.
It should remain visible until: Completed, Cancelled, or Rescheduled.
Use clear text such as: Overdue — 2 days.
Do not rely only on red color.

### 18. Follow-Up Completion
When a follow-up is completed:
* Status becomes Completed.
* Completion date is stored.
* It leaves the active Dashboard follow-up list.
* The historical task remains associated with the client.
Do not delete completed tasks.

### 19. Follow-Up Cancellation
When cancelled:
* Status becomes Cancelled.
* It leaves the active list.
* Historical record remains.
Do not delete the task.

### 20. Client Notes
Provide a simple internal Notes area on the client record.
Notes are internal. Clients must never see internal notes.
A note should have: Author, Date/time, Text.
Keep notes simple. Do not build a full document editor.

### 21. Meeting History
The client record should show the client's meetings.
Example: Sept 18 — Initial Consultation — Completed, Sept 24 — Follow-Up — Scheduled
Selecting a meeting should lead to the appropriate meeting record.
Do not duplicate the meeting data.

### 22. Client Activity
Provide a simple chronological activity area where useful.
Examples:
Sept 18 — Client booked meeting
Sept 18 — Meeting completed
Sept 18 — Follow-up assigned to Ivan
Sept 20 — Proposal sent
Do not build an elaborate audit-style CRM timeline. Keep it understandable.

### 23. Archive Client
Client records are permanent by default.
However, an authorized Administrator should be able to: Archive Client.
When archived:
* Client disappears from the active client list.
* History remains.
* Meetings remain.
* Follow-ups remain.
* Notes remain.
* Files/links remain.
* Client can still be searched/opened by authorized users later.

### 24. Restore Client
An archived client can be restored.
Restoring the client should restore it to the active client list with its historical information intact.

### 25. Permanent Client Deletion
Do not implement permanent client deletion as a normal action.
We want to preserve business history.
If a permanent deletion mechanism is required later, it should be a separate Primary Admin-only decision.
For Module 8: Archive, don't delete.

### 26. Client Privacy
Client information is internal business information.
A client guest must never be able to access: Client records, Pipeline, Follow-ups, Internal notes, Internal activity, Other clients, Team information, Internal Chat.
Client access remains limited to the specific meeting experience from Module 7.

### 27. Team Access
Client records should be visible to:
* Primary Admin
* Appropriate Administrators
* Authorized members of the responsible team
Do not automatically expose every client to every Team Member unless the permission system says they should have access.
Use backend authorization.

### 28. Team Assignment
Each client should have a responsible team.
Example: Client: ABC Construction, Team: Contractor Appointment Setting.
If the responsible team changes, update the client record rather than duplicating the client.

### 29. Team Leader Permissions
Use the permission model already established.
A Team Leader should not automatically gain full CRM access.
Give them access according to the permissions they actually have been granted.
For example, a Team Leader may be allowed to: View clients assigned to their team, Create follow-ups, Assign or reassign follow-ups, Update pipeline stages.
but may not be allowed to: View clients belonging to unrelated teams, Delete client records, Change organization-wide settings, Change Administrator permissions.
All permissions must be enforced server-side, not merely by hiding buttons in the interface.

### 30. Client Pipeline Visibility
The client pipeline should be visible from the Clients area.
Use a simple visual organization such as columns or a clear stage selector.
Do not make the pipeline visually complicated.
The purpose is to let me quickly understand: Where is this client right now?

### 31. Pipeline Stage Counts
The Clients view may show simple counts such as:
New Booking — 4, Meeting Scheduled — 3, Follow-Up — 6, Proposal — 2.
Do not build analytics or forecasting. These are simple counts for orientation only.

### 32. Client Pipeline Board
A desktop view may use a simple board layout.
Example:
NEW BOOKING (ABC Construction)
MEETING SCHEDULED (XYZ Roofing)
FOLLOW-UP (Smith Electric)
PROPOSAL (Johnson HVAC)
WON / LOST (Completed clients)
On smaller screens, the pipeline must collapse into a mobile-friendly list or horizontal section without creating horizontal page overflow.

### 33. Changing Pipeline Stage
Authorized users should be able to change a client's stage.
A stage change must update the existing client record.
It must not create a new client.
It should also be recorded in the client's activity history.

### 34. Automatic Stage Rules
Automatic advancement should happen only when an actual system event supports the change.
Do not automatically guess what happened.
For example: Cal.com booking -> New Booking, Meeting scheduled -> Meeting Scheduled, Meeting ends -> Meeting Completed, Follow-up created -> Follow-Up.
But don't automatically move: Follow-Up -> Proposal unless an actual proposal action is recorded.
Likewise, do not automatically mark: Won or Lost without an authorized user or explicit business event doing so.

### 35. Client Outcome and Pipeline Must Stay Separate
Keep these as two different fields.
Pipeline Stage: Where the client currently is in the process.
Client Outcome: What we currently know about the client's response/result.
For example: Pipeline: Follow-Up, Outcome: Interested.
Do not overwrite one with the other.

### 36. Client Outcome Selection
Authorized users can change the client outcome to any of our approved choices.
The current outcome should be visible on the client record.

### 37. Follow-Up Creation
A follow-up can be created from the client record.
Keep this form short. Do not create a complicated task-management system.

### 38. Follow-Up From Meeting
After a meeting ends, an authorized user should be able to create a follow-up directly from the meeting/client context.
The system can automatically suggest: Follow-Up as the next pipeline stage.
The user must still be able to change it.

### 39. Follow-Up Assignment Rules
The default assignee should be determined automatically from the responsible meeting/client/team context.
But an authorized person can reassign it.
No duplicate task should be created.

### 40. Follow-Up Notifications
Use the existing Notification system.
Do not create a separate notification mechanism.

### 41. Follow-Up Reminders
Respect each user's notification/reminder preferences.
Do not assume every person wants identical reminder timings.
The user's preferences control their reminders.

### 42. Follow-Up Completion
When a follow-up is completed, require no unnecessary confirmation screens.
The user can select: Complete, and the status becomes: Completed.
Store the completion date/time. The historical task remains available on the client record.

### 43. Follow-Up Reopening
An authorized user should be able to reopen a completed follow-up if necessary.
This must preserve the history rather than deleting and recreating the task.

### 44. Client Notes
The Notes section should support simple internal notes.
Keep the Notes interface simple chronological text. Do not build a rich-text editor.

### 45. Internal Only
Everything in: Notes, Pipeline, Follow-Ups, Client Activity is internal Robots Helper information.
A client guest must never see these.

### 46. Client Activity
Record important events in a simple chronological activity history.
Examples: Client created, Booking received, Booking rescheduled, Meeting completed, Pipeline changed, Outcome changed, Follow-up created, Follow-up reassigned, Follow-up completed, Client archived.
Do not record every insignificant UI action.

### 47. Audit vs. Client Activity
Keep the distinction clear.
Client Activity: Useful business history visible to authorized team members.
Admin Audit Log: Security/administrative history used by Administrators.
Don't merge the two into one confusing log.

### 48. Admin Audit Events
Important changes should continue using the existing Audit Log.
Examples: Client archived, Team assignment changed, Pipeline manually changed, Assignee changed, Administrative deletion attempt, Permission-related client changes.
Do not expose the internal audit details to clients or ordinary users.

### 49. Client Archive Confirmation
Because archiving changes active business visibility, use a simple confirmation.
Example: Archive ABC Construction?
The client and all history will be preserved and can be restored later. Cancel | Archive Client.
Do not permanently delete the record.

### 50. Restore Client
An authorized Administrator can restore an archived client.
After restoration: Client returns to active Clients, History remains intact, Meetings remain intact, Follow-ups remain intact, Notes remain intact, Activity remains intact.

### 51. Archived Client View
Archived clients should not clutter the main active list.
Provide a simple: Archived Clients view/filter for authorized users.
Do not put all archived clients into the default active list.

### 52. Client Search
A simple search within Clients is appropriate.
Search should support useful identifiers such as: Client name, Company, Email.
Do not build the global search system here. Global search remains a later module.

### 53. Filtering
Keep filtering minimal.
Useful filters can include: Pipeline Stage, Responsible Team, Assigned Person, Active / Archived.
Do not create dozens of filter options.

### 54. Client Record Permissions
Use the existing permission system.
At minimum, distinguish between: View, Create, Edit, Archive, Manage Follow-Ups.
Use the actual permission architecture from Module 1 rather than creating a separate CRM permissions system.

### 55. Team Member Access
A normal Team Member should only receive client-management capabilities when explicitly granted.
Do not automatically assume: Team Member = full client access. Permissions must be intentional.

### 56. Team Leader Access
A Team Leader may be granted permissions for clients associated with their team.
But this must depend on the permissions assigned to that particular Team Leader.

### 57. Administrator Access
Administrators may receive broader client permissions according to the permissions granted by the Primary Admin.
Do not hard-code every Administrator as having unlimited CRM control.

### 58. Primary Admin
I, the Primary Admin, must retain full control over all client records and client-management permissions.
No Administrator or Team Leader may remove or demote the Primary Admin.
Existing Primary Admin protections must remain untouched.

### 59. Google Drive Client Files
Now that Google Drive is being used for attachments, structure the client-file architecture so that files can eventually be associated with the appropriate client.
For example: Robots Helper → Clients → ABC Construction.
Do not create an elaborate folder tree yet unless the current Drive implementation already supports it cleanly.
The important requirement is: Files must retain a reliable client relationship.

### 60. Client Files
Authorized users should eventually be able to see files associated with the client.
For this module:
* Preserve the existing Google Drive attachment mechanism.
* Do not create duplicate storage systems.
* Do not expose private internal files to the client.
* Maintain organization-level access controls.
A later module can enhance the full client document system.

### 61. Client Meeting Record
The client record should link to all associated meetings.
The user should be able to select a meeting and open its meeting information.
Do not duplicate meeting records.

### 62. Client Booking History
Show the client's booking history when available.
This helps identify repeat engagements.
Do not create a separate booking database unrelated to the existing Cal.com integration.
Use the booking information already stored in Robots Helper.

### 63. Rescheduling
If a Cal.com booking is rescheduled:
The client record should continue to point to the same booking.
The meeting time should update.
Do not create a duplicate client.
Do not create a duplicate meeting unless Cal.com itself creates a genuinely new booking.

### 64. Cancellation
If a booking is cancelled:
The associated meeting should show: Cancelled.
The client's historical record remains intact.
The client should not disappear from the database.

### 65. Client Dashboard Integration
The existing Dashboard should now use live client data.
The Active Client Follow-Ups section must display real follow-ups.
The Dashboard should prioritize items needing attention.
Do not make the Dashboard display every client.

### 66. Smart Overview Integration
The Smart Overview can surface:
* New client booking
* Meeting soon
* Follow-up due
* Follow-up overdue
* Important client activity
Keep it concise. Do not turn it into a full CRM dashboard.

### 67. Meetings Integration
The Meetings area should be able to connect a meeting to its client record.
Selecting the meeting should allow the user to reach the client record.
Do not duplicate the meeting information between systems.

### 68. Notifications Integration
Use Module 5.
New client-related events may create notifications such as: New client booking, Follow-up due, Follow-up overdue, Client meeting starting.
Do not create duplicate notification records just because the information appears in several UI areas.

### 69. Real-Time Updates
When one authorized user changes: Pipeline stage, Follow-up status, Assignee, Client information, other authorized users viewing the same client context should receive the update without requiring a refresh, where technically practical.
Do not allow unauthorized users to receive these changes.

### 70. Conflict Handling
If two authorized users edit the same client at approximately the same time, avoid silently overwriting important information.
At minimum, use server timestamps and a safe update strategy.
If a true conflict is detected, show a simple message such as: "This client record was updated by another team member. Please refresh and review the latest information."
Do not silently lose another person's changes.

### 71. Responsive Client Interface
Test: 1440px, 768px, 375px
The client record, pipeline, follow-ups, notes, and client list must all work at these sizes.
On mobile, prioritize: 1. Client identity, 2. Pipeline stage, 3. Next follow-up, 4. Meetings, 5. Notes, 6. History.
Do not make the user scroll through a massive desktop-style table.

### 72. Accessibility
Continue all accessibility standards from previous modules:
Large readable text, High contrast, Clear borders, 44x44px minimum controls, Keyboard accessibility, Meaningful accessible labels, Text-based status information, No color-only communication.
Pipeline stages must be understandable without relying only on color.

### 73. Light and Dark Mode
Client records, pipeline, follow-ups, and notes must work in: Light Mode and Dark Mode.
Maintain the existing visual system. Do not invent a completely separate CRM theme.

### 74. Security Requirements
Test with real authenticated users.
Prove that:
* Unauthorized users cannot read clients.
* Unauthorized users cannot change clients.
* Unauthorized users cannot change pipeline.
* Unauthorized users cannot modify follow-ups.
* Unauthorized users cannot see internal notes.
* Clients cannot access internal client records.
* Cross-organization users cannot access Robots Helper client data.
* Archived clients remain protected.
* Google Drive file access follows the same authorization rules.
Use backend authorization.

### 75. Organization Isolation
A user from another organization must receive zero client data from Robots Helper.
They must not be able to: Read clients, Search clients, Create clients inside Robots Helper, Modify clients, Create follow-ups for Robots Helper clients, Read internal notes, Read pipeline information.
Test this directly.

### 76. Client Guest Isolation
A client guest must never be able to use the client record system.
The guest should only have access to the specific meeting experience established in Module 7.
Do not accidentally expose /clients or related application routes to guests.

### 77. No Permanent Delete
Do not create a destructive client delete operation.
The normal lifecycle is: Active → Archived → Restored.
Historical business information should be preserved.

### 78. Regression Testing
After Module 8 is complete, rerun: Module 1, Module 2, Module 3, Module 4, Module 5, Module 6, Module 7.
Also test: Cal.com webhook workflow, Jitsi separate-tab workflow, Google Drive file access, Notifications, Chat, Dashboard.
Nothing in the Client module should break the existing application.

### 79. Module 8 Definition of Done
Module 8 is complete only when all required tests pass.
Tests: Client record, Pipeline, Follow-Ups, Notes & Activity, Permissions, Privacy, Responsive, Accessibility, Themes, Regression.

### 80. Module 8 Completion Report
Complete the provided report template.
