import "server-only";
import { createClient } from "@/lib/supabase/server";
import { callIdSchema } from "./validation";

export async function incomingCallStillRinging(value: unknown, userId: string) {
  const id = callIdSchema.safeParse(value);
  if (!id.success) return false;
  const client = await createClient();
  const { data: session } = await client.rpc("call_push_session_active");
  if (session !== true) return false;
  const { data } = await client.from("call_signals").select("status,created_at,meetings!inner(status,ended_at)")
    .eq("id", id.data).eq("callee_id", userId).maybeSingle();
  const meeting = (Array.isArray(data?.meetings) ? data.meetings[0] : data?.meetings) as unknown as { status: string; ended_at: string | null } | null;
  const elapsed = Date.now() - Date.parse(data?.created_at ?? "");
  return data?.status === "ringing" && elapsed >= 0 && elapsed < 35_000
    && Boolean(meeting && ["ringing", "active"].includes(meeting.status) && !meeting.ended_at);
}
