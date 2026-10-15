import { Webhook } from "svix";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const Envelope = z.object({ type: z.string().min(1) });
const Event = z.object({ type: z.string(), created_at: z.iso.datetime({ offset: true }), data: z.object({ email_id: z.string().min(1) }) });
const tracked = new Set(["email.sent", "email.delivered", "email.delivery_delayed", "email.bounced", "email.complained", "email.failed", "email.suppressed"]);

export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Email delivery webhook is not configured" }, { status: 503 });
  const body = await request.text();
  if (body.length > 256000) return Response.json({ error: "Payload too large" }, { status: 413 });
  const id = request.headers.get("svix-id") ?? "";
  try {
    new Webhook(secret).verify(body, { "svix-id": id, "svix-timestamp": request.headers.get("svix-timestamp") ?? "",
      "svix-signature": request.headers.get("svix-signature") ?? "" });
  } catch { return Response.json({ error: "Invalid signature" }, { status: 401 }); }
  let verified: unknown;
  try { verified = JSON.parse(body); } catch { return Response.json({ error: "Invalid email event" }, { status: 400 }); }
  const envelope = Envelope.safeParse(verified);
  if (!envelope.success) return Response.json({ error: "Invalid email event" }, { status: 400 });
  if (!tracked.has(envelope.data.type)) return Response.json({ success: true, ignored: true });
  const parsed = Event.safeParse(verified);
  if (!parsed.success) return Response.json({ error: "Invalid email event" }, { status: 400 });
  try {
    const { error } = await createAdminClient().rpc("record_booking_email_provider_event", { p_event_id: id,
      p_provider_id: parsed.data.data.email_id, p_event_type: parsed.data.type, p_occurred_at: parsed.data.created_at });
    if (error) throw error;
    return Response.json({ success: true });
  } catch { return Response.json({ error: "Could not store email delivery event" }, { status: 503 }); }
}
