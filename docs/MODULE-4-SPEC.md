# Robots Helper — Module 4 · Chat & Conversations

_Transcription of "RH Team App Module 4" (the PDF Horace sent, 2026-09-07). Kept in the repo
so `MODULE-4-PLAN.md` and the completion report can cite section numbers._

---

Rommel,

I have officially approved **Module 3 — People & Teams** as Primary Admin.

We are now moving to **Module 4 — Chat & Conversations**. This is the first major
communication module.

The development rule remains:

**Build → Test → Fix → Retest → Pass → Submit Report → Primary Admin Approval → Next Module**

Do not move to Module 5 until Module 4 has passed all required tests and I have approved it.

The goal is to build a **simple, clean, fast, highly readable internal chat system** for Robots
Helper. Do not turn this into Slack or Microsoft Teams. We deliberately want a much simpler
experience.

## 1. Two Types of Conversations

Exactly two core conversation types:

**People** — one-on-one conversations (e.g. Horace ↔ Rommel).

**Teams** — one shared conversation for each team: Social Media Video Creation, Social Media
Posting, Solar Appointment Setting, Contractor Appointment Setting, Construction Matchmaking.

There are **no separate project channels** in this version. There are **no threaded
conversations**. There is **one main chronological conversation per team**.

## 2. Main Chat Layout

Two areas: **People** (individual team members) and **Teams** (team conversations). A person
who belongs to several teams still appears **only once under People**.

## 3. Conversation Area

Selecting a person or team opens the conversation and shows the chronological stream.
Do not use message threads. Do not use nested replies. The conversation remains one simple
chronological stream.

## 4. Chat Window Visual Design

This is important. The conversation area must look like a **distinct bordered box**, not text
floating across the whole page. On desktop the main conversation box should use approximately
**70% of the available screen width**, leaving comfortable surrounding space.

The conversation box should have: a clearly visible border; rounded corners where appropriate;
a clean, modern appearance; plenty of internal spacing; easy-to-read messages; clear separation
between messages. The width can be responsive, but ~70% on a large desktop is the starting target.

## 5. Chat Colors

Conversation box: **black or near-black background**. Message text: **white**. Surrounding
application area: a **soft teal / light blue-green / muted green** family, providing strong
contrast against the dark box without becoming distracting.

Overall feel: **clean + modern + colorful + easy to understand**. Do not use overly bright neon
colors. Do not make it look like a gaming application. The dark conversation box should clearly
stand out from the surrounding background.

## 6. Message Bubbles

Keep presentation simple. Messages from the current user and other users should be visually
distinguishable — however, **do not use color alone to identify who sent the message**. Always
show the person's name where appropriate. Use readable spacing rather than complicated bubble
designs.

## 7. Typography

Use the accessibility standards from Modules 1–3: large readable text, strong contrast,
adequate line spacing, comfortable spacing between messages, clear sender names. Do not make
chat text tiny. Do not sacrifice readability to fit more messages on screen.

## 8. Message Composer

At the bottom of the conversation box, clearly a separate input area, placeholder
`Type your message…`, with a visible border.

## 9. Sending a Message

**Press Enter → Send.** There must also be a visible **Send** button at the right of the
composer, so there are two ways to send. **Shift + Enter** creates a new line.

## 10. Composer Buttons

Exactly: text field, attachment, microphone / voice message, send. Do not add unnecessary
buttons. No GIF search. No stickers. No dozens of formatting tools. Keep the composer simple.

## 11. Sending Attachments

Implement the basic attachment mechanism. Maximum individual attachment size is **100 MB**.
Any normal file type may be accepted, but **dangerous executable files must be blocked**.

Files are ultimately intended to use **Google Drive as the primary long-term storage
location**, but do not build the complete Google Drive organization system in Module 4 — that
comes later. For now, make the attachment architecture safe and compatible with the future
Drive integration.

## 12. File Security

**Do not trust the filename extension alone.** Where practical, validate file type and reject
dangerous executable content. The interface should show a clear error if a file is rejected,
e.g. `This file type isn't allowed.` or `File is larger than 100 MB.` Do not expose technical
stack traces to users.

## 13. Message Reactions

Users can react to messages. The initial emoji set: 👍 Like · ❤️ Love/appreciation ·
☕ Good morning/coffee · 🎉 Celebration · 🕺 Fun/great job · 👏 Well done · 😊 Happy/thanks ·
🔥 Excellent · ✅ Done/approved · 🙏 Thanks · 😂 Funny.

Keep reactions easy to access but **do not clutter every message with a huge row of emojis**.
A reaction menu can appear when a message is selected or hovered.

## 14. Message Actions

When a message is selected: 🔊 Read Aloud · 📋 Copy · ✏️ Edit · 🗑 Delete · 🙂 React. For
messages with attachments, the appropriate attachment action. **Do not include Reply** — we
explicitly decided against threaded replies.

## 15. Read Aloud — ADMIN ONLY

This is a very important requirement. **Read Aloud / Text-to-Speech is specifically for me
because I am vision impaired.** It is not a normal team-wide feature.

For the **Primary Admin account — Horace**: Read Aloud is available.
For every other user: **Read Aloud is NOT available.**

Do not show a disabled button. Do not show a grayed-out option. Do not show an unavailable
setting. For non-Admin users the feature should simply **not exist in their visible
interface**. The backend permission must also prevent unauthorized use.

## 16. Read Aloud Interaction

A dedicated 🔊 Read Aloud action selected from the message actions reads that message aloud.
Do not make clicking the entire message automatically trigger speech — a normal message click
remains a normal message interaction.

## 17. Voice Messages

🎤 Tap microphone → recording starts. ⏹ Stop → recording stops. ▶️ Preview → user can listen.
Then **Send** or **Discard**. Do not automatically send a recording when the user stops; the
user must be able to preview it first.

## 18. Voice Message Display

Approximately: sender name, `🎤 Voice Message`, `▶️ 0:34`, and eventually a **Transcript**.
The audio must remain playable. The transcript must be stored with the voice message.

## 19. Automatic Voice Transcription

Every sent voice message should eventually support **audio + transcript**; the transcript will
be important for future search. For Module 4, implement the voice-message architecture and
transcription path as specified. If an external transcription API is required, use a
**development-friendly solution and document any API cost**. Do not introduce an expensive
enterprise transcription service just to get the module working.

## 20. Message Editing

Users may edit **their own messages**. When edited, **do NOT show "Edited."** The message
simply displays the corrected version.

## 21. Message Deletion

For a user's own message: **Delete → message disappears completely.** Do not replace it with
"Message deleted". We explicitly chose complete disappearance for the user-facing chat.

## 22. Admin Message Deletion

The Primary Admin can delete another user's message. The message disappears from the visible
conversation, but the system must create an **internal audit record** documenting: which
message was deleted, which conversation it belonged to, who deleted it, and when. The deleted
content does not need to remain visible to normal users. Use the existing audit-log/security
architecture from previous modules.

## 23. Delivery Status

Messages should display **✓ Sent** and **✓✓ Delivered**. Do **not** implement a Read status.
We intentionally decided not to show "Read" or "Seen at 9:42 PM". Keep it simple.

## 24. Real-Time Messaging

Chat must update in real time — a message must arrive **without refreshing the page**, in both
directions. Use the existing Supabase architecture appropriately for realtime messaging.

## 25. Message Ordering

Messages display chronologically; new messages appear at the correct end. Ordering must be
based on **reliable server-side timestamps**. Do not rely exclusively on the user's local clock.

## 26. Online / Presence Indicator

Status can show Available / In a meeting / Away / Offline, displayed as **readable text**. Do
not communicate status only by colored dots. The complete realtime presence system can be
refined in a later module; for now make Chat compatible with the Modules 1–3 status model.

## 27. Conversation Permissions

One-on-one conversations are accessible **only to their participants**; a non-participant must
not be able to read them. Team conversations are accessible to the **current active members**
of that team per the team's authorization rules. A person removed from a team must **no longer
have active access** to that team's conversation. Historical business records must remain intact.

## 28. Team Chat

Each active team has exactly **one primary shared conversation**. Do not create General,
Announcements, Projects, Random, AI Agent or Client Outreach channels — those are intentionally
excluded from this version.

## 29. Archived Teams

When a team is archived, its chat should no longer appear as an active conversation for current
team use, but the historical conversation must remain available per the application's
historical-data permissions. **Do not destroy the conversation merely because the team was
archived.**

## 30. Removed Team Members

A person removed from a team **immediately loses active access** to that team's chat, retains
access to other teams they still belong to, and historical records remain preserved.

## 31. New Conversation Behavior

Selecting a person opens the conversation with that person. If no messages exist yet, show a
clean empty state — `Start a conversation with Rommel` — then the composer. Do not create
unnecessary onboarding screens.

## 32. Mobile Chat

Must work on desktop, tablet and phone. On mobile the People/Teams list can collapse into a
drawer or another simple navigation mechanism. The conversation should use the available screen
width — **do not preserve the desktop 70% width on a phone**; on a phone the conversation should
occupy essentially the available content width.

## 33. Desktop Width

On a large desktop display, use approximately **70% of the available content width** for the
main conversation area. Do not force an exact percentage if it harms usability; the purpose of
the 70% target is surrounding visual space and contrast.

## 34. Color Recommendation

Restrained palette. Conversation box: near-black. Message text: white. Surrounding app area:
soft teal / light blue-green / muted green. Accent: **one consistent accent color** for actions
such as Send and selected states. Do not use many competing accent colors. The chat should be
colorful but calm.

## 35. Dark Mode

Dark mode must remain readable. **Do not make the entire application pure black** simply because
the conversation box is black. The conversation can be near-black while the surrounding
interface uses a slightly different dark tone — that creates visual separation.

## 36. Light Mode

In light mode the conversation box can remain dark/near-black with white text, while the
surrounding application area uses the approved light teal / light blue-green / muted green
direction, creating a clear visual frame around the conversation.

## 37. Keyboard Accessibility

Chat must be usable from a keyboard. At minimum: the composer can receive focus; Enter sends;
Shift + Enter creates a newline; buttons reachable by keyboard; actions have accessible names;
emoji reaction, attachment and voice controls are all keyboard accessible. Do not build a
mouse-only experience.

## 38. Touch Accessibility

Continue the **44×44px minimum target** rule, especially for Send, Microphone, Attachment,
Reaction, More actions and navigation controls. Do not make the icons tiny.

## 39. Offline Behavior

The application should detect temporary connectivity loss, show an **Offline indication**, and
automatically attempt to reconnect. A message being composed must not disappear because of a
temporary connection failure. If a message has not been sent successfully, protect it locally so
it can be recovered/sent when the connection returns. **Do not silently lose typed messages.**

## 40. Error Messages

User-facing errors should be simple, e.g. `Message could not be sent. Trying again…` — not
`Supabase websocket exception: code 1006`. Technical details go into logs, not the interface.

## 41. Do Not Build These Yet

Jitsi meetings · meeting lobby · client guest access · Cal.com · client CRM · client pipeline ·
meeting recording · Google Drive automatic folder organization · global search · advanced
notification system · admin settings · invite-by-email workflow · invite links.

The Chat module can provide the interfaces/hooks required for those future features, but do not
build the future systems prematurely.

## 42. Database / Architecture

Use the existing Supabase architecture. At minimum, Chat should have appropriate structures for:
conversations · conversation participants · messages · message reactions · attachments · voice
messages · voice transcripts · timestamps · message ownership · conversation type · team
relationship where applicable.

**Use stable IDs. Do not use names as relational keys.**

## 43. Security

Every private conversation must be protected with backend authorization. **Test directly with
real authenticated user tokens.** Do not trust frontend filtering.

For example: a non-participant attempting to read a private conversation through the API must
receive **zero unauthorized message data**. A Team Member removed from a team must not be able
to use an old session/token to continue reading that team's active conversation. **Test the
backend, not just the UI.**

## 44. Primary Admin Permissions

The Primary Admin must retain: the ability to delete any message; access to necessary
administrative records; existing Primary Admin protections. **Do not weaken any Module 1–3
security rule.**

## 45. Regression Testing

Run the complete existing test suites for Modules 1, 2 and 3 after completing Module 4. Adding
Chat must not break authentication, Dashboard, People, Teams, team permissions, organization
isolation, Primary Admin protection, accessibility, or responsive layout.

## 46. Module 4 Definition of Done

Module 4 is complete only when all required tests pass.

**Conversations:** one-on-one works · team conversation works · People list works · Teams list
works · person appears only once even when in multiple teams · team has one shared conversation ·
no threads exist · chronological order works.

**Messaging:** text message sends · Enter sends · Shift+Enter newlines · Send button sends ·
messages appear in realtime · messages persist correctly · Sent indicator works · Delivered
indicator works · **Read indicator does not exist** · user can edit own message · edited message
shows no "Edited" label · user can delete own message · own deleted message disappears · admin
can delete another user's message · admin deletion creates an audit record.

**Reactions:** emoji reaction system works · approved emojis available · multiple users can react
appropriately · reactions do not clutter normal display · reaction controls keyboard accessible.

**Attachments:** attachment control works · files up to 100 MB accepted when otherwise allowed ·
files over 100 MB rejected · dangerous executable files blocked · clear error when rejected.

**Voice:** microphone starts recording · stop ends recording · preview works · user can discard
before sending · user can send after preview · voice message plays back · transcript is
created/stored correctly · voice message appears correctly in conversation.

**Read Aloud:** Primary Admin can see it · Primary Admin can use it · non-Admin users do not see
it · non-Admin users cannot invoke it directly through backend/API · clicking a normal message
does not automatically trigger speech.

**Permissions:** private conversation only accessible to participants · team conversation
accessible to current authorized team members · removed team member loses active access · other
organization cannot access the conversation · backend authorization enforced · direct
unauthorized API requests rejected.

**Responsive Design:** 1440px · 768px · 375px · no horizontal overflow · long messages wrap ·
long names do not break the layout · chat controls remain usable on mobile.

**Visual Design:** conversation has a clearly visible border · desktop conversation area is
approximately 70% width · conversation uses dark/near-black background · message text is white
and readable · surrounding area uses the approved teal/light blue-green/muted green direction ·
visual hierarchy is clear · light mode works · dark mode works.

**Accessibility:** keyboard navigation works · all controls have accessible names · interactive
controls meet 44×44px · status is not communicated by color alone · contrast checks pass · text
remains readable at the established accessibility sizes.

**Offline:** offline state detectable · automatic reconnect works · typed unsent message
protected · message can be sent after reconnecting · no silent message loss.

**Regression:** Module 1 tests still pass · Module 2 tests still pass · Module 3 tests still pass ·
typecheck passes · lint passes · production build passes.

## 47. Testing Rule

**Build → Test → Fix → Retest → Pass.** If any test fails, fix it, then run it again. Do not
move to Module 5 while a known failure remains.

## 48. Module 4 Completion Report — required format

```
Robots Helper — Module 4 Completion Report
Builder: Rommel   Module: Chat & Conversations   Version: ____   Date: ____

Overall Result: PASS / FAIL

Test Summary
| Category | Result | Notes |
| People conversations | PASS/FAIL | |
| Team conversations | PASS/FAIL | |
| Text messaging | PASS/FAIL | |
| Realtime updates | PASS/FAIL | |
| Message actions | PASS/FAIL | |
| Reactions | PASS/FAIL | |
| Attachments | PASS/FAIL | |
| Voice messages | PASS/FAIL | |
| Voice transcription | PASS/FAIL | |
| Admin Read Aloud | PASS/FAIL | |
| Non-Admin Read Aloud restriction | PASS/FAIL | |
| Permissions | PASS/FAIL | |
| Admin deletion/audit | PASS/FAIL | |
| Offline/reconnect | PASS/FAIL | |
| Desktop 1440px | PASS/FAIL | |
| Tablet 768px | PASS/FAIL | |
| Phone 375px | PASS/FAIL | |
| Light mode | PASS/FAIL | |
| Dark mode | PASS/FAIL | |
| Accessibility | PASS/FAIL | |
| Module 1 regression | PASS/FAIL | |
| Module 2 regression | PASS/FAIL | |
| Module 3 regression | PASS/FAIL | |
| Typecheck | PASS/FAIL | |
| Lint | PASS/FAIL | |
| Production build | PASS/FAIL | |

Problems Found        — document every problem discovered.
Fixes Completed       — document every fix.
Retest Results        — every failed test retested. All required tests passed: YES / NO
Screenshots / Evidence — People chat, Team chat, message composer, reactions, attachment,
                         voice message, Admin Read Aloud, desktop, tablet, phone, light mode,
                         dark mode, empty conversation state, populated conversation state.
Security Evidence     — private conversation isolation, team conversation authorization,
                         admin message deletion, audit record, non-Admin Read Aloud
                         restriction, organization isolation.
Unfinished Items      — list anything incomplete.

Builder Sign-Off:     Rommel _______________  Date _______________
Primary Admin Review: (do not proceed to Module 5 until approved)
Primary Admin Approval: _______________  Date _______________
```

## Final Instruction From Horace

Rommel, Module 3 has been officially approved. Now build Module 4 — Chat & Conversations.

This is an important module, but **keep it simple**. I want Robots Helper to feel easier to use
than Slack or Microsoft Teams. The most important things are: easy to see, easy to understand,
easy to type, easy to send, easy to make a voice message, and easy for me to read messages using
my Admin-only Read Aloud feature.

The chat conversation should have the distinct bordered design we discussed, with the dark
conversation area and colorful surrounding area. Do not add features just because other chat
applications have them. Build only what we have specified.

**Build → Test → Fix → Retest → Pass → Report.** Once Module 4 passes all tests, send me the
completion report for my Primary Admin review. — Horace
