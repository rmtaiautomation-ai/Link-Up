import "server-only";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dailyInternalMeetingsEnabled } from "./selection";
import { ensureDailyRoom, retireDailyRoom } from "./rooms";

/** Called only after successful authenticated internal creation. Next keeps the
 * work alive after the response; SQL owns the lease, retries and end races.
 * Preparation issues no participant credentials and opens no media connection.
 */
export function scheduleDailyRoomPreparation(orgId: string, meetingId: string, hostId: string) {
  if (!dailyInternalMeetingsEnabled(orgId)) return;
  after(async () => {
    try {
      const db = await createClient();
      const [membership, meeting] = await Promise.all([
        db.from("org_members").select("user_id").eq("org_id", orgId).eq("user_id", hostId)
          .eq("status", "active").is("removed_at", null).maybeSingle(),
        db.from("meetings").select("id,org_id,host_id,meeting_type").eq("id", meetingId).eq("org_id", orgId).maybeSingle(),
      ]);
      if (membership.error || !membership.data || meeting.error || !meeting.data ||
        meeting.data.host_id !== hostId || meeting.data.org_id !== orgId || meeting.data.id !== meetingId ||
        !["call", "instant", "team_meeting"].includes(meeting.data.meeting_type)) return;
      await ensureDailyRoom(createAdminClient(), orgId, meetingId);
    } catch {
      // Bounded best effort: joins retain authoritative on-demand preparation.
      // No provider payload, key, meeting capability or JWT is logged here.
    }
  });
}

/** Only an unavailable authoritative meeting can be retired. A signal timeout
 * racing Answer must not close a now-active conference. In-flight provider work
 * retains the existing durable retirement lease/backoff for worker recovery.
 */
export function scheduleDailyRoomCleanup(orgId: string, meetingId: string) {
  if (!dailyInternalMeetingsEnabled(orgId)) return;
  after(async () => {
    try { await retireDailyRoom(createAdminClient(), orgId, meetingId, { onlyUnavailable: true }); }
    catch { /* Durable retirement is retried by the existing lifecycle worker. */ }
  });
}
