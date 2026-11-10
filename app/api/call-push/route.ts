import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { pushConfig } from "@/lib/push/config";
import { subscriptionSchema, validPushEndpoint } from "@/lib/push/validation";
export const runtime = "nodejs";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  if ((await getAccessState()).kind !== "allowed") return json({ error: "Sign in to enable notifications." }, 401);
  const config = pushConfig();
  const ready = config ? await (await createClient()).rpc("call_push_session_active") : null;
  const available = Boolean(config && !ready?.error && ready?.data === true);
  return json({ available, publicKey: available ? config!.publicKey : null });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Invalid origin." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return json({ error: "JSON required." }, 415);
  if ((await getAccessState()).kind !== "allowed") return json({ error: "Sign in to manage notifications." }, 401);
  // Read incrementally: do not trust a caller-provided Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return json({ error: "Invalid request." }, 400);
  let text = ""; let size = 0; const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > 4096) { await reader.cancel(); return json({ error: "Request too large." }, 413); }
    text += decoder.decode(value, { stream: true });
  }
  let body;
  try { body = JSON.parse(text + decoder.decode()); } catch { return json({ error: "Invalid request." }, 400); }
  const client = await createClient();
  if (body?.action === "register") {
    if (!pushConfig()) return json({ error: "Call notifications are not available yet." }, 503);
    const parsed = subscriptionSchema.safeParse(body.subscription);
    if (!parsed.success) return json({ error: "Unsupported notification subscription." }, 400);
    const s = parsed.data;
    const { error } = await client.rpc("register_call_push", { p_endpoint: s.endpoint, p_p256dh: s.keys.p256dh, p_auth: s.keys.auth });
    if (error) return json({ error: "Could not enable notifications. Try disabling device notifications first, then enable again." }, 409);
    return json({ enabled: true });
  }
  if (!["status", "disable"].includes(body?.action) || typeof body.endpoint !== "string" || !validPushEndpoint(body.endpoint))
    return json({ error: "Invalid request." }, 400);
  const { data, error } = await client.rpc(body.action === "status" ? "call_push_registered" : "disable_call_push", { p_endpoint: body.endpoint });
  if (error) return json({ error: "Could not check device notifications. Please sign in again." }, 409);
  return json({ enabled: body.action === "status" && data === true });
}
