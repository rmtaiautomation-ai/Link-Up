import "server-only";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Best-effort history, just as before, but outside call placement's response path.
 * Capture the original server event time so a fast Cancel/Answer stays ordered.
 * No admin client, retries, credentials or private payload logging.
 */
export function scheduleCallStartedHistory(callerId: string, calleeId: string, startedAt: string) {
  let attempted = false;
  after(async () => {
    if (attempted) return;
    attempted = true;
    try {
      const client = await createClient();
      const { data: conversationId, error } = await client.rpc("open_direct_conversation", {
        p_other_user_id: calleeId,
      });
      if (error || !conversationId) {
        console.error("Call history update failed: conversation unavailable.");
        return;
      }
      const { error: insertError } = await client.from("messages").insert({
        conversation_id: conversationId as string,
        sender_id: callerId,
        body: JSON.stringify({ event: "started" }),
        kind: "call_log",
        created_at: startedAt,
      });
      if (insertError) console.error("Call history update failed: message unavailable.");
    } catch {
      console.error("Call history update failed: service unavailable.");
    }
  });
}
