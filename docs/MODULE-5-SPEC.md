# Robots Helper — Module 5 · Notifications & Activity (and Google Drive Storage Migration)

_Transcription of "RH Team App Module 5" based on Horace's approved specification and instructions._

---

## 1. Scope & Primary Directives

1. **Google Drive Attachment Storage Migration**:
   - Move chat attachment storage from Supabase Storage to Google Drive (§29).
   - Preserve existing database schema and backward compatibility (`storage_path` column).
   - Protect file access behind authenticated proxy routes with database-enforced RLS.
   - Enforce file safety (50 MB limit, dangerous executable blocking).
   - Unified storage adapter handles both Google Drive (preferred) and Supabase Storage (fallback).

2. **Module 5: Notifications & Activity**:
   - Centralized notifications feed at `/notifications`.
   - Real-time updates without page reload.
   - Unread indicator badge on TopNav.
   - Dashboard notifications card replacement with live queries.
   - Granular user preferences (messages, meeting reminders, client bookings).
   - Automatic triggers on message creation with strict deduplication and participant privacy.

---

## 2. Notification Types

The following notification kinds are supported:
- `message`: Direct chat message from a colleague.
- `team_message`: Message posted in a team shared conversation.
- `meeting_soon`: Upcoming meeting reminder.
- `client_booking`: New client booking or appointment.
- `file`: Attachment received.
- `follow_up`: Action item / client follow-up due.
- `admin_action`: Administrative alert or role update.

---

## 3. Real-Time Delivery & Fan-Out

- PostgreSQL trigger `trg_messages_notify` executes on `AFTER INSERT ON public.messages`.
- Automatically determines valid recipients:
  - Direct conversation: the other participant (never the sender).
  - Team conversation: all active members of the team (`removed_at is null`, excluding the sender).
- Evaluates recipient preferences before creating notification rows.
- Strict deduplication via partial unique index `(user_id, event_id)` with `event_id = 'msg:' || NEW.id`.
- Realtime publication via `supabase_realtime` delivers live updates directly to active browser sessions.

---

## 4. User Experience & Accessibility

- Visual distinction for unread state: bold title, primary accent border, and unread indicator dot.
- Timestamps display relative elapsed time (e.g. "5m ago") with full localized datetime on hover.
- Click-through navigation directs users to genuine, functional pages (`/chats?c=...`, `/meetings`, `/dashboard`).
- Offline status detection and recovery banner auto-refreshes when network returns.
- Full theme support (Light and Dark mode) adhering to WCAG contrast standards.
- Minimum 44×44px interactive touch targets.

---

## 5. Security & Authorization Guarantees

- Personal isolation: users can only view their own notifications (`user_id = auth.uid() and is_org_member(org_id)`).
- Direct client `INSERT` and `DELETE` on `notifications` are strictly revoked.
- Marking as read is restricted to the owner's own notifications.
- Preferences table (`notification_preferences`) is strictly private to each user.
