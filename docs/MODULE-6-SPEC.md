RH Team App Module 6
Audio Calling & Jitsi Meetings
Rommel,
I have reviewed the progress through Module 5 and we are now ready to begin Module 6 — Audio Calling & Jitsi Meetings.
This module introduces the actual meeting/calling experience into Robots Helper.
The development rule remains:
Build → Test → Fix → Retest → Pass → Submit Report → Primary Admin Approval → Next Module
Do not move into the Cal.com/client-booking module until Module 6 has passed all required tests and I have approved it.

1. Module 6 Goal
Build the Robots Helper audio-only calling and meeting system using Jitsi Meet.
The goal is to make calling as simple as possible:
Click Call → the audio meeting opens.
No complicated meeting setup.
No video.
No camera interface.
No unnecessary meeting controls.

2. Audio Only
This is one of the most important requirements.
Robots Helper meetings are audio-first and audio-only.
The normal meeting interface must NOT contain:
Camera button
Video button
Video preview
Video grid
Camera settings
Video background settings
Video layout controls
Do not expose Jitsi's normal video-centric experience if those controls can be hidden or disabled.
The user should experience Robots Helper as an audio meeting application.

3. Internal Person-to-Person Calling
From the People area and/or Chat area, an authorized user should be able to select:
Call
Example:
Rommel
→ Call
The system should create/open an appropriate Jitsi audio meeting and bring the participants into it.
The caller should not have to manually copy and paste a Jitsi URL.

4. Team Calling
A Team should eventually be callable as well.
Example:
Solar Appointment Setting
→ Start Meeting
The active members of that team can be invited/join the meeting.
The exact membership handling should respect the current team membership and permissions from Module 3.
Do not create a second team-management system.

5. Start Meeting Button
The Dashboard already has a Start Meeting action.
Make that action functional.
When the user presses:
Start Meeting
the system should open the Robots Helper audio meeting experience.
Do not require the user to manually configure a room.

6. Unique Meeting Room
Every meeting instance must use a unique meeting identifier/room.
Do not create one permanent global Jitsi room for the entire organization.
For example:
Meeting 12345
is different from:
Meeting 12346
This prevents unrelated conversations from accidentally sharing the same room.

7. Meeting Participants
The meeting screen must clearly identify participants.
At minimum:
Horace
Rommel
Ivan
Do not depend only on colored dots or avatars.
Names should be readable.

8. Meeting Controls
The meeting screen should provide only the controls that make sense for audio meetings.
Recommended controls:
🎙 Mute / Unmute
💬 Chat
🖥 Share Screen
👥 Participants
✋ Raise Hand
🔴 Leave Meeting
Do not add camera/video controls.

9. Screen Sharing
Screen sharing is allowed.
The meeting can be audio-only while still allowing:
Share Screen
This is important for:
Demonstrating software
Showing automation
Reviewing documents
Showing dashboards
Troubleshooting
Screen sharing must not activate a camera.

10. Meeting Chat
The meeting may have a simple meeting chat.
However, do not turn this into a second permanent Robots Helper conversation system.
The main persistent communication remains the normal Robots Helper Chat module.
Jitsi meeting chat is only for the duration/context of the meeting unless Jitsi provides a clear meeting transcript/history mechanism we intentionally use later.
Do not duplicate the entire Chat system.

11. Incoming Calls
When someone calls a Robots Helper user, the receiving user should see a clear incoming-call notification.
Example:
📞 Incoming callRommel is calling
Provide:
Answer
Decline
The user must be able to clearly distinguish an incoming call from a normal notification.

12. Answering a Call
Selecting:
Answer
should immediately open the appropriate Jitsi audio meeting.
The user should not have to:
Copy a URL
Enter a room name
Type their name
Sign in again
Configure video
The application already knows who they are.

13. Declining a Call
Selecting:
Decline
should close the incoming-call notification.
The caller should receive an appropriate notification that the call was declined.
Keep it simple.
Do not create a complicated voicemail system.

14. Missed Calls
If a user does not answer a call, the system should be able to record:
Missed Call
Example:
📞 Missed call from Rommel9:42 PM
This should appear in the appropriate notification/activity area.
Do not create a separate complicated call-history application.

15. Call State
The system should distinguish between:
Calling
Ringing
Connected
Declined
Missed
Ended
These states should be represented cleanly in the application's logic.
Do not rely solely on what the Jitsi iframe happens to display.

16. Active Meeting State
While a user is inside an active meeting, their status should be able to show:
In a meeting
This should integrate with the existing status system from previous modules.
For example:
Rommel — In a meeting
Do not create a second unrelated presence/status system.

17. Meeting Duration
Display the meeting duration while connected.
Example:
00:17:42
The time should begin when the meeting becomes connected.

18. Leaving a Meeting
When the user selects:
Leave Meeting
they should leave the audio session.
Do not automatically close the entire application.
Return them to the appropriate Robots Helper page.

19. Meeting End
When everyone leaves, the meeting should end appropriately.
Do not leave abandoned rooms appearing as active meetings forever.
A meeting record should be able to represent:
Started
Ended
Duration
Participants
for future meeting-history features.
Do not build the full meeting-history UI yet.

20. Jitsi Integration
Use Jitsi's supported embedding/integration method rather than trying to recreate WebRTC/audio infrastructure ourselves.
The Robots Helper application should control the surrounding experience.
The goal is:
Robots Helper UI
→ Jitsi handles the underlying meeting technology
Do not expose unnecessary Jitsi controls.

21. Authentication
A signed-in Robots Helper user should be able to join an internal meeting without entering their name again.
The system already knows:
User
Organization
Team memberships
Permissions
Use the authenticated identity.

22. Meeting Authorization
A person must not be able to join an internal meeting simply by guessing a room name.
Meeting access must be controlled through the Robots Helper application's authorization mechanism.
A team member should only gain access to meetings they are authorized to attend.
Do not rely solely on the secrecy of the Jitsi room URL.

23. Organization Isolation
A person from another organization must not be able to use Robots Helper meeting identifiers to enter an internal meeting they are not authorized to attend.
Test this directly with authenticated accounts from separate organizations.
Backend authorization must enforce the boundary.

24. Team Membership Changes
If a person is removed from a team, they must not retain ongoing authorization to newly join that team's future meetings.
Test with the same still-valid session/token, just as we did with Chat.
Do not assume logging out is required before permissions change.

25. Primary Admin
The Primary Admin remains:
Horace
The existing Primary Admin protections from Modules 1–5 must remain intact.
Do not weaken them.

26. Team Leaders
Team Leaders can eventually host/manage meetings for their assigned teams according to the permission system.
Do not create hard-coded Team Leader powers.
Use the existing permissions architecture.

27. No Client Meetings Yet
Do NOT implement the complete client-meeting workflow in this module.
Specifically, do not yet build:
Cal.com booking integration
Client confirmation email
Client reminder email
Guest client access
Client waiting room
Client admission workflow
Client company labeling
Client-specific meeting pipeline
Client meeting outcome
Those belong in the next module after internal Jitsi calling passes.
This module should prove that Robots Helper can reliably conduct internal audio meetings.

28. No Meeting Recording Yet
Do not implement meeting recording in Module 6.
We already decided that:
Recording is audio-only
Recording is controlled by the Primary Admin
Everyone must receive a clear recording notification
Recordings eventually go to Google Drive
That will be implemented later with the client/meeting workflow.
Do not add recording simply because Jitsi makes it available.

29. No Video
Again, this requirement is absolute.
Do not allow:
Camera activation
Video previews
Video tiles
Video galleries
The application is designed as an audio meeting system with optional screen sharing.

30. Responsive Meeting Interface
Test:
1440px desktop
768px tablet
375px phone
The meeting experience must remain usable at all three sizes.
On a phone:
Controls must remain reachable
Names must remain readable
No horizontal overflow
Leave Meeting must remain obvious

31. Accessibility
Continue the accessibility standards from all previous modules.
Meeting controls must:
Have real accessible names
Be keyboard accessible where practical
Meet 44×44px touch-target requirements
Be readable at the established text size
Not rely solely on color
Remain usable in light/dark themes where the surrounding Robots Helper interface is displayed
Important controls should have both icon and text where practical.

32. Notifications Integration
Use the Module 5 notification system.
Examples:
Incoming Call
Missed Call
Meeting starting
You were invited to a meeting
Do not create a separate notification database.
Use the existing notification architecture.

33. Real-Time Behavior
Call state must update in real time.
For example:
Rommel calls Horace
Horace sees:
📞 Rommel is calling
If Rommel hangs up before Horace answers, the incoming-call state should disappear/change appropriately.
Do not require a page refresh.

34. Network Failure
If the user's internet connection drops during a meeting:
Display a clear status.
For example:
Connection lost — reconnecting…
Attempt reconnection where technically supported.
Do not silently leave the user wondering whether the meeting is still active.

35. Jitsi Failure Handling
If Jitsi cannot initialize, show a simple user-friendly message.
Example:
We couldn't start the meeting. Please try again.
Technical Jitsi errors should go to logs.
Do not expose stack traces or technical implementation details to the user.

36. Duplicate Meetings
Avoid accidentally creating multiple meeting rooms when the user double-clicks:
Call
or:
Start Meeting
Use an appropriate loading/disabled state while the meeting is being created.

37. Meeting Data
Create appropriate database structures for:
Meeting ID
Organization ID
Meeting type
Host
Participants
Team relationship if applicable
Room identifier
Start time
End time
Duration
Status
Use stable IDs.
Do not use names as database keys.

38. Privacy
Do not expose private meeting information to unauthorized users.
For internal meetings:
Only authorized participants receive relevant notifications.
Only authorized users can join.
Cross-organization access is blocked.

39. Performance
Avoid creating unnecessary network requests.
Do not repeat the N+1 performance problem discovered in Module 4.
Test meeting startup time and call-state transitions.
Do not make a user wait unnecessarily because several independent API requests could have been batched.

40. Keep Module 6 Focused
Do not add:
Client CRM
Cal.com
Meeting recording
Global search
Follow-up system
Scheduling calendar
Video
Complicated call history
AI meeting summaries
AI meeting assistant
Those belong to later modules.

41. Definition of Done
Module 6 is complete only when all required tests pass.
Internal Calling
User can call another authorized user.
Recipient receives incoming-call notification.
Recipient can answer.
Recipient can decline.
Caller receives correct decline behavior.
Missed call is recorded.
Call state updates in real time.
No page refresh is required.
Duplicate call creation is prevented.
Jitsi
Jitsi meeting starts.
Audio works.
Participants can hear one another.
Mute/unmute works.
Participants list works.
Meeting chat works appropriately.
Screen sharing works.
Raise Hand works where supported.
Leave Meeting works.
Meeting duration displays correctly.
Meeting end is recorded.
No video/camera controls are exposed.
Team Meetings
Team can start an authorized audio meeting.
Team membership is respected.
Removed team member loses access to future team meetings.
Team Leader permissions use the existing authorization system.
Authorization
Unauthorized user cannot join a meeting.
Non-participant cannot obtain protected meeting information.
Cross-organization meeting access is blocked.
Backend authorization passes direct-token tests.
Primary Admin protections remain intact.
Notifications
Incoming call notification works.
Missed call notification works.
Meeting-related notifications use Module 5's notification system.
Unauthorized users receive no private meeting notifications.
Responsive
1440px passes.
768px passes.
375px passes.
No horizontal overflow.
Meeting controls remain usable.
Accessibility
Keyboard access where appropriate.
Accessible names pass.
44×44px controls pass.
Color is not the sole communication method.
Text remains readable.
Themes
Light mode works.
Dark mode works.
Network/Error Handling
Connection loss is handled.
Reconnection works where supported.
Jitsi startup failure produces a usable message.
Technical errors are logged rather than shown to users.
Regression
Run all previous test suites:
Module 1 regression passes.
Module 2 regression passes.
Module 3 regression passes.
Module 4 regression passes.
Module 5 regression passes.
Typecheck passes.
Lint passes.
Production build passes.

42. Module 6 Completion Report
Robots Helper — Module 6 Completion Report
Builder: RommelModule: Audio Calling & Jitsi MeetingsVersion: __________Date: __________
Overall Result
PASS / FAIL
Test Summary
Test
Result
Notes
Person-to-person calling
PASS / FAIL


Incoming call
PASS / FAIL


Answer
PASS / FAIL


Decline
PASS / FAIL


Missed call
PASS / FAIL


Real-time call state
PASS / FAIL


Jitsi startup
PASS / FAIL


Audio
PASS / FAIL


Mute/unmute
PASS / FAIL


Participants
PASS / FAIL


Meeting chat
PASS / FAIL


Screen sharing
PASS / FAIL


Raise hand
PASS / FAIL


Leave meeting
PASS / FAIL


Meeting duration
PASS / FAIL


Meeting end
PASS / FAIL


No-video requirement
PASS / FAIL


Team meetings
PASS / FAIL


Authorization
PASS / FAIL


Organization isolation
PASS / FAIL


Notification integration
PASS / FAIL


Network failure handling
PASS / FAIL


1440px
PASS / FAIL


768px
PASS / FAIL


375px
PASS / FAIL


Accessibility
PASS / FAIL


Light mode
PASS / FAIL


Dark mode
PASS / FAIL


Module 1 regression
PASS / FAIL


Module 2 regression
PASS / FAIL


Module 3 regression
PASS / FAIL


Module 4 regression
PASS / FAIL


Module 5 regression
PASS / FAIL


Typecheck
PASS / FAIL


Lint
PASS / FAIL


Production build
PASS / FAIL



Problems Found
Document every problem discovered.
Fixes Completed
Document every fix.
Retest Results
Every failed test must be fixed and retested.
All required tests passed: YES / NO
Screenshots / Evidence
Include screenshots showing:
Incoming call
Active audio meeting
Mute
Participants
Screen sharing
Leave Meeting
Team meeting
Desktop
Tablet
Phone
Light mode
Dark mode
Error/failure state if applicable
Security Evidence
Provide evidence showing:
Authorized user can join
Unauthorized user cannot join
Cross-organization access is blocked
Team removal revokes future meeting access
Notifications respect meeting permissions
Builder Sign-Off
Rommel: __________________________Date: __________________________
Primary Admin Review
Do not proceed to Module 7 until I have reviewed and approved Module 6.
Primary Admin Approval: __________________________Date: __________________________

Final Instruction From Horace
Rommel, we are now building the actual calling system for Robots Helper.
Keep it extremely simple.
I want someone to be able to think:
“I need to talk to Rommel.”
Click:
Call
And that's it.
The meeting opens, the two people can talk, share their screen if necessary, and leave.
No video. No complicated meeting setup. No unnecessary controls.
Use Jitsi to handle the underlying meeting technology, while keeping the experience inside the Robots Helper interface.
Do not begin the Cal.com/client-meeting module until this internal audio-calling system has passed every test and I have approved it.
Build → Test → Fix → Retest → Pass → Report.
— Horace
