# Robots Helper — Module 3 · People & Teams

_Transcription of "RH Team App Module 3" (the PDF Horace sent, 2026-09-04). Module 2's
spec was never version-controlled; this file keeps Module 3's contract in the repo where
the plan and completion report can cite it._

---

Rommel,

I have officially approved **Module 2 — Dashboard** as Primary Admin.

We are now moving to **Module 3 — People & Teams**.

The development rule remains:

**Build → Test → Fix → Retest → Pass → Submit Report → Primary Admin Approval → Next Module**

Do not begin Module 4 until Module 3 has passed all required tests and I have approved it.

The purpose of this module is to build the **People and Teams management system** for
Robots Helper. Keep it simple. We are building the foundation for team management, not a
full project-management system.

## 1. Organization

There is only **one organization**: **Robots Helper**

The different services offered by Robots Helper are represented as **Teams**, not separate
organizations.

Current teams/services:

1. Social Media Video Creation
2. Social Media Posting
3. Solar Appointment Setting
4. Contractor Appointment Setting
5. Construction Matchmaking — final name may change later

Do not hard-code these names into business logic. The application must allow the Primary
Admin to add, rename, archive, restore, and eventually delete teams.

## 2. People Section

Create a functional **People** area. It should show the members of Robots Helper who are
currently active. Each person should have, at minimum:

- Name
- Email
- Profile photo/avatar, when available
- Role
- Account status
- Teams they belong to

A person must appear **only once** in the People directory even when that person belongs
to multiple teams. Example: **Ivan** on Solar Appointment Setting, Social Media Video
Creation, and Social Media Posting should still appear only once under People.

## 3. Team Section

Create a functional **Teams** area. Each team should show:

- Team name
- Number of members
- Team Leader(s), if assigned
- Active/Archived status

Clicking a team should display its current active members. Do not create multiple accounts
for the same person just because they belong to different teams.

## 4. Multiple Team Membership

One of the most important requirements. A single user must be able to belong to one, two,
three, or more teams. There should be no architectural restriction that forces a person to
belong to only one team. This must be a proper **many-to-many relationship** between Users
and Teams. Do not duplicate the user record.

## 5. Adding Team Members to Teams

An authorized administrator/team manager should be able to assign an **existing** Robots
Helper member to a team (e.g. add Ivan to Solar Appointment Setting, Social Media Video
Creation, Social Media Posting). Adding Ivan to another team must not create another Ivan
account.

## 6. Removing a Person from a Team

An authorized administrator should be able to remove a user from a team. The person should
remain a Robots Helper member and remain in any other teams they belong to. Removing
someone from one team must not delete their user account.

## 7. Team Leader Assignment

A Team Leader is a person who has been given Team Leader status and appropriate
permissions. The system must support assigning a Team Leader to a team. Their permissions
must remain **explicitly controlled by the permission system from Module 1**. Do not
automatically give every Team Leader unrestricted permissions.

## 8. Multiple Team Leaders

The architecture should allow more than one Team Leader for a team if the Primary Admin
later chooses. Do not hard-code a team to exactly one leader. The initial interface can
remain simple.

## 9. Primary Admin

The Primary Admin remains **Horace**, with ultimate authority over People and Teams. The
Primary Admin must be able to: view all members; view all teams; assign members to teams;
remove members from teams; assign Team Leaders; remove Team Leader status; manage team
membership; create teams; rename teams; archive teams; restore teams. Do not provide
another role with unrestricted Primary Admin authority.

## 10. Administrators

Administrators can receive permissions from the Primary Admin. Do not assume every
Administrator automatically has every People/Team permission unless explicitly granted.
All sensitive changes must be enforced by the backend. Hiding a button is not sufficient
security.

## 11. Team Leaders

Team Leaders can only perform actions they have actually been granted. One Team Leader
might have "manage their team / add members / remove members"; another may have fewer. Use
the Module 1 permission system rather than a separate hard-coded Team Leader security
system.

## 12. Team Member

Normal Team Members see the teams and people they are authorized to see. They must not be
able to make administrative changes unless explicitly granted permission.

## 13. Create a Team

Authorized administrators can create a new team requiring at least a **Team Name**. Do not
require unnecessary fields. Do not require a Team Leader during creation — one can be
assigned afterward.

## 14. Rename a Team

Authorized users with permission can rename a team. Renaming must not: create a second
team; delete team history; remove its members; break team membership relationships. The
team keeps its **unique internal ID** while only the display name changes.

## 15. Archive a Team

Teams are **archived**, not immediately destroyed. When archived: it disappears from the
normal active-team list; its historical information remains; team members are not deleted
from Robots Helper; existing historical records remain connected; the team can later be
restored. Do not permanently delete a team as the normal action.

## 16. Restore a Team

An authorized administrator can restore an archived team, returning it to the active list
with its historical membership/records intact.

## 17. Permanent Team Deletion

An exceptional action. Only the Primary Admin should eventually have access to it. Not
available to Team Leaders. Use a strong confirmation step. **If the implementation is not
yet ready to permanently delete teams safely, leave that action out of the UI rather than
implementing an unsafe delete.**

## 18. Team Membership History

Do not destroy organizational history because a person leaves a team. A previous
association should remain available to historical records where appropriate. Current
active membership is removed; historical business records are not destroyed.

## 19. Removing a Person From Robots Helper

Different from removing someone from a team. If a member is removed from the organization:
their account/access is disabled or removed per the existing account-state system; their
historical messages and business records remain; their name remains attached to historical
records; their data is not destructively erased. Do not implement destructive user
deletion. Use the account/data relationships from Module 1.

## 20. Member Search

A simple search/filter may be included within the People area if straightforward (typing
"Ivan" returns Ivan). Do not build the complete Global Search system — this is only a
local People/Teams convenience.

## 21. Team Search

A simple team filter/search may also be included if straightforward. Again, not the
application's global search system.

## 22. People and Teams Navigation

The main five-item navigation remains: **Dashboard | Chats | Meetings | Notifications |
Settings**. Do not add a sixth main navigation item just for People or Teams. People and
Teams should be accessible in the appropriate area without changing the approved primary
navigation structure — a People/Teams management area associated with the Dashboard or
appropriate management interface. Do not redesign the entire navigation system.

## 23. Responsive Design

Must work at 1440px desktop, 768px tablet, 375px phone. The interface must not: overflow
horizontally; overlap; become unreadable; require extremely precise clicking; break when
names are long. Names should wrap naturally rather than being cut off. Buttons must remain
usable on smaller screens.

## 24. Light and Dark Mode

People and Teams must work correctly in Light Mode and Dark Mode. Continue the
contrast/accessibility standards from Modules 1 and 2. Do not create a separate visual
language for People & Teams.

## 25. Accessibility

Continue previous requirements: large readable text; strong contrast; clear borders;
clearly labeled controls; at least 44×44px touch targets for enabled interactive
controls; keyboard accessibility; status information must not depend solely on color. A
user's role should be readable as text (e.g. "Ivan White — Team Leader"), not simply an
icon or color.

## 26. Security

All People and Team permissions must be enforced server-side. Use the existing
authorization architecture. Test permissions with actual signed-in user tokens. Do not
consider a feature secure because the frontend hides the button. Test the backend
directly — e.g. if a Team Member should not rename a team, make a direct API/database
request with that Team Member's authenticated credentials and confirm it is rejected.

## 27. Data Isolation

A user from another organization must not be able to: read Robots Helper people; read
Robots Helper teams; add themselves to Robots Helper teams; modify Robots Helper teams;
modify Robots Helper members. Continue using Row Level Security or equivalent backend
enforcement. Do not rely on frontend filtering.

## 28. No Chat Yet

Do not build the actual Chat system. People and Teams screens may contain placeholders for
future actions (Chat, Call) but those actions must not expose unfinished functionality.
Actual Chat is Module 4.

## 29. No Meetings Yet

Do not build Jitsi meetings, meeting rooms, meeting lobby, meeting recording, or client
meetings in Module 3.

## 30. No Invitations Yet

Do not build the complete invitation workflow (invite by email, generate invite link) in
Module 3. However, the People/Teams architecture must be compatible with those future
workflows.

## 31. Keep the UI Simple

Do not turn this into an employee-management system. Do not add: payroll; employee
evaluations; time tracking; HR records; complex organizational charts; unnecessary
statistics; project-management dashboards. The purpose is simply: **Who is in Robots
Helper, what teams do they belong to, and who manages each team?**

## 32. Definition of Done

Module 3 is complete only when every required test passes.

**People:** People area loads for authorized users; active members appear; each person
appears only once; name displayed; email displayed where appropriate; role displayed;
account status available; team membership displayed.

**Teams:** active teams appear; team name displays correctly; member count displays
correctly; Team Leader displays correctly; archived status handled correctly.

**Multiple Membership:** one person can belong to multiple teams; no duplicate user
account is created; removing someone from one team does not remove them from other teams;
team memberships remain correctly associated with the same user ID.

**Team Management:** authorized user can create / rename a team; add / remove an existing
member; assign / remove Team Leader status; archive a team; archived team disappears from
active listings; archived team remains available for historical purposes; authorized
Administrator can restore an archived team.

**Permissions:** Primary Admin can perform all authorized People/Team operations;
Administrator permissions enforced correctly; Team Leader permissions enforced correctly;
Team Member cannot perform unauthorized administrative actions; backend rejects
unauthorized API/database requests.

**Primary Admin Protection:** another Administrator cannot remove / demote / disable
Horace; protections continue to work after all Team/People changes.

**Historical Data:** removing a member from a team does not delete their historical
records; archiving a team does not destroy historical records; renaming a team does not
destroy its historical identity.

**Organization Isolation:** a different organization's user cannot read RH members / read
RH teams / modify RH teams / add themselves to RH.

**Responsive Design:** 1440px / 768px / 375px pass; long names do not break the layout; no
horizontal overflow.

**Themes:** light mode passes; dark mode passes; contrast checks pass.

**Accessibility:** keyboard navigation passes; controls have accessible names; interactive
targets meet 44×44px; role/status information is understandable without color alone.

## 33. Testing Requirement

Use the established workflow: **Build → Test → Fix → Retest → Pass.** If anything fails,
fix it, then retest it. Do not move on with known failures.

## 34. Module 3 Completion Report — required format

```
Robots Helper — Module 3 Completion Report
Builder: Rommel   Module: People & Teams   Version: ____   Date: ____

Overall Result: PASS / FAIL

Test Results
| Test | Result | Notes |
| People area | PASS/FAIL | |
| Active members | PASS/FAIL | |
| Unique person display | PASS/FAIL | |
| Roles | PASS/FAIL | |
| Team membership display | PASS/FAIL | |
| Active teams | PASS/FAIL | |
| Create team | PASS/FAIL | |
| Rename team | PASS/FAIL | |
| Add member to team | PASS/FAIL | |
| Remove member from team | PASS/FAIL | |
| Multiple team membership | PASS/FAIL | |
| Team Leader assignment | PASS/FAIL | |
| Team Leader permissions | PASS/FAIL | |
| Archive team | PASS/FAIL | |
| Restore team | PASS/FAIL | |
| Historical preservation | PASS/FAIL | |
| Primary Admin protection | PASS/FAIL | |
| Backend authorization | PASS/FAIL | |
| Organization isolation | PASS/FAIL | |
| Desktop 1440px | PASS/FAIL | |
| Tablet 768px | PASS/FAIL | |
| Phone 375px | PASS/FAIL | |
| Light mode | PASS/FAIL | |
| Dark mode | PASS/FAIL | |
| Accessibility | PASS/FAIL | |

Problems Found        — document every problem discovered.
Fixes Completed       — document every fix.
Retest Results        — every failed test retested. All required tests passed: YES / NO
Screenshots / Evidence — People, Teams, multiple team membership, Team Leader, archived
                         team, desktop, tablet, phone, light mode, dark mode.
Unfinished Items      — list anything incomplete.

Builder Sign-Off:     Rommel _______________  Date _______________
Primary Admin Review: (do not proceed to Module 4 until approved)
Primary Admin Approval: _______________  Date _______________
```

## Final Instruction From Horace

Module 2 has been officially approved. Now build Module 3 — People & Teams. Keep it
simple. I want to know: Who is on the Robots Helper team? What teams do they belong to?
Who is the Team Leader? Who has permission to make changes? Nothing more is needed in this
module. Do not start Chat, Jitsi, Cal.com, notifications, Google Drive, or the client CRM.
Build → Test → Fix → Retest → Pass → Report. Once everything passes, send me the Module 3
Completion Report. — Horace
