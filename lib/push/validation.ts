import { z } from "zod";

// Exact provider hosts: no arbitrary endpoints, ports, credentials or redirects.
const hosts = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]);
export function validPushEndpoint(value: string): boolean {
  try {
    const u = new URL(value);
    return value.length <= 2048 && value === u.href && u.protocol === "https:" && hosts.has(u.hostname)
      && !u.port && !u.username && !u.password && !u.search && !u.hash && u.pathname.length > 1;
  } catch { return false; }
}
export const subscriptionSchema = z.object({
  endpoint: z.string().refine(validPushEndpoint),
  keys: z.object({ p256dh: z.string().regex(/^B[A-Za-z0-9_-]{86}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/) }),
});
export const callIdSchema = z.string().uuid();
