import { randomUUID } from "node:crypto";

export function fixtureDailyToken(properties: Record<string, any>) {
  const p = properties;
  // Matches the real provider's comma-separated permission encoding.
  const kinds: Record<string,string> = {audio:"a",video:"v",screenVideo:"sv",screenAudio:"sa",customVideo:"cv",customAudio:"ca"};
  const claims = { r:p.room_name, ud:p.user_id, n:p.user_name, nbf:p.nbf, exp:p.exp,
    ejt:p.eject_at_token_exp, o:p.is_owner, vo:p.start_video_off, ao:p.start_audio_off,
    epui:p.enable_prejoin_ui, ss:p.enable_screenshare, er:p.enable_recording === false ? "" : "cloud",
    erui:p.enable_recording_ui, sr:p.start_cloud_recording, ast:p.auto_start_transcription,
    p:{ cs:p.permissions.canSend.map((kind: string) => kinds[kind]).join(","), ca:p.permissions.canAdmin } };
  return [Buffer.from(JSON.stringify({ alg:"HS256" })).toString("base64url"), Buffer.from(JSON.stringify(claims)).toString("base64url"), "fixture-signature"].join(".");
}

export function dailyProviderFixture(domain: string) {
  const rooms = new Map<string, Record<string, any>>();
  const tokens: Record<string, any>[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    const name = path.split("/").at(-1)!;
    if (path === "/v1/meeting-tokens") {
      const { properties } = JSON.parse(String(init?.body)); tokens.push(properties);
      return Response.json({ token:fixtureDailyToken(properties) });
    }
    if (init?.method === "DELETE") { rooms.delete(name); return Response.json({ deleted:true }); }
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)); const key = name === "rooms" ? body.name : name;
      if (name !== "rooms" && !rooms.has(key)) return Response.json({}, { status:404 });
      const room = { id:rooms.get(key)?.id ?? randomUUID(), name:key, url:`https://${domain}/${key}`,
        privacy:body.privacy, config:body.properties };
      rooms.set(key,room); return Response.json(room);
    }
    return rooms.has(name) ? Response.json(rooms.get(name)) : Response.json({}, { status:404 });
  };
  return { rooms,tokens,fetcher };
}
