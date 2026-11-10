import { expect, test } from "vitest";
import { validPushEndpoint, subscriptionSchema } from "@/lib/push/validation";
test.each(["http://fcm.googleapis.com/a", "https://127.0.0.1/a", "https://fcm.googleapis.com.attacker.test/a", "https://fcm.googleapis.com:444/a", "https://user@fcm.googleapis.com/a", "https://fcm.googleapis.com/a#secret", "https://fcm.googleapis.com/a?url=x", "https://fcm.googleapis.com/"])("rejects unsafe destinations: %s", value => expect(validPushEndpoint(value)).toBe(false));
test.each(["https://fcm.googleapis.com/fcm/send/a", "https://web.push.apple.com/a", "https://updates.push.services.mozilla.com/wpush/v2/a"])("allows exact browser service: %s", value => expect(validPushEndpoint(value)).toBe(true));
test("rejects invalid encryption keys", () => expect(subscriptionSchema.safeParse({ endpoint: "https://fcm.googleapis.com/a", keys: { p256dh: "secret", auth: "a" } }).success).toBe(false));
