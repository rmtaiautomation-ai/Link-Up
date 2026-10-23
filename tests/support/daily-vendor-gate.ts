import { createHmac, timingSafeEqual } from "node:crypto";

/** QA-only ingress. Never mounted by Next or imported by application code. */
export function createDailyVendorGate(options: {
  secret: string;
  email: string;
  eventSlug: string;
  selectedUid?: string;
  select: (uid: string) => void;
  capture: (raw: string, signature: string, trigger: string) => void;
  dispatch: (request: Request) => Promise<Response>;
}) {
  if (options.secret.length < 32 || !options.email || !options.eventSlug) throw new Error("Incomplete QA ingress configuration.");
  let selectedUid = options.selectedUid;
  let deliveries = 0;
  return async (request: Request) => {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health" && !url.search) {
      return Response.json({ status: "qa-receiver" });
    }
    if (url.pathname !== "/api/webhooks/calcom" || url.search) return new Response(null, { status: 404 });
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 262_144) return new Response(null, { status: 413 });
    const signature = request.headers.get("x-cal-signature-256") ?? "";
    const expected = createHmac("sha256", options.secret).update(raw).digest();
    if (!/^[a-f\d]{64}$/i.test(signature) || !timingSafeEqual(Buffer.from(signature, "hex"), expected)) {
      return Response.json({ error: "Invalid signature" }, { status: 401 });
    }
    let event;
    try { event = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
    if (!event || typeof event !== "object" || Array.isArray(event)) return new Response(null, { status: 400 });
    if (event.triggerEvent === "PING") return options.dispatch(requestFrom(raw, signature));
    const payload = event.payload;
    if (!["BOOKING_CREATED", "BOOKING_CANCELLED"].includes(event.triggerEvent) ||
      !payload || typeof payload !== "object" || Array.isArray(payload) ||
      typeof payload.uid !== "string" || !/^[a-z\d_-]{8,200}$/i.test(payload.uid)) {
      return Response.json({ ignored: true });
    }
    // Both selectors are required even for a valid signature. No wildcard org,
    // attendee, event type, reschedule or arbitrary future booking can enter.
    if (payload.type !== options.eventSlug || !Array.isArray(payload.attendees) || payload.attendees.length !== 1 ||
      typeof payload.attendees[0]?.email !== "string" ||
      payload.attendees[0].email.trim().toLowerCase() !== options.email.trim().toLowerCase()) {
      return Response.json({ ignored: true });
    }
    if (!selectedUid) {
      if (event.triggerEvent !== "BOOKING_CREATED" || !Number.isFinite(Date.parse(event.createdAt)) ||
        !Number.isFinite(Date.parse(payload.startTime)) || !Number.isFinite(Date.parse(payload.endTime)) ||
        Date.parse(payload.endTime) <= Date.parse(payload.startTime)) return new Response(null, { status: 400 });
      // Synchronous durable pin happens before dispatch/await. Concurrent first
      // deliveries cannot replace the selected identity, including after restart.
      options.select(payload.uid);
      selectedUid = payload.uid;
    }
    if (payload.uid !== selectedUid) return Response.json({ ignored: true });
    if (++deliveries > 100) return new Response(null, { status: 429 });
    options.capture(raw, signature, event.triggerEvent);
    return options.dispatch(requestFrom(raw, signature));
  };
}

function requestFrom(raw: string, signature: string) {
  return new Request("http://127.0.0.1/api/webhooks/calcom", {
    method: "POST", body: raw, headers: { "content-type": "application/json", "x-cal-signature-256": signature },
  });
}
