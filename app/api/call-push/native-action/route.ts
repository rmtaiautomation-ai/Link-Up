import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  scheduleNativeCallEnd,
  verifyNativeCallActionToken,
} from "@/lib/push/fcm";

export const runtime = "nodejs";

const bodySchema = z.object({
  callId: z.string().uuid(),
  action: z.literal("decline"),
  token: z.string().min(16).max(512),
});

/**
 * Cookie-free endpoint authenticated by a per-call HMAC token so pressing "Decline"
 * on an Android lock screen while LinkUp is closed immediately marks the call declined
 * and stops ringing on all devices.
 */
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400, headers });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid payload" }, { status: 400, headers });
  }

  const admin = createAdminClient();
  const { data: sig } = await admin
    .from("call_signals")
    .select("id, callee_id, meeting_id, status, meetings!inner(meeting_type)")
    .eq("id", parsed.data.callId)
    .maybeSingle();

  if (!sig) {
    return Response.json({ error: "Call not found" }, { status: 404, headers });
  }

  if (
    !verifyNativeCallActionToken(
      parsed.data.token,
      sig.id,
      sig.callee_id,
      "decline",
    )
  ) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  if (sig.status === "ringing") {
    await admin
      .from("call_signals")
      .update({ status: "declined", responded_at: new Date().toISOString() })
      .eq("id", sig.id)
      .eq("status", "ringing");

    const meetingObj = Array.isArray(sig.meetings) ? sig.meetings[0] : sig.meetings;
    const meetingType = (meetingObj as { meeting_type?: string } | null)?.meeting_type;
    if (meetingType !== "team_meeting") {
      await admin
        .from("meetings")
        .update({ status: "declined", ended_at: new Date().toISOString() })
        .eq("id", sig.meeting_id)
        .eq("status", "ringing");
    }

    scheduleNativeCallEnd(sig.id, sig.callee_id);
  }

  return Response.json({ ok: true }, { headers });
}
