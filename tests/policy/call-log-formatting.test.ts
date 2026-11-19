import { describe, expect, test } from "vitest";
import { formatMessagePreview } from "@/lib/chat/format";
import { formatNotificationBody } from "@/lib/notifications/types";

describe("formatMessagePreview", () => {
  test("formats voice message kind", () => {
    expect(formatMessagePreview(null, "voice")).toBe("🎤 Voice message");
    expect(formatMessagePreview("raw-audio-path", "voice")).toBe("🎤 Voice message");
  });

  test("formats ended call JSON into Call ended", () => {
    const raw = JSON.stringify({ event: "ended", durationSeconds: 229 });
    expect(formatMessagePreview(raw, "call_log")).toBe("📞 Call ended");
    expect(formatMessagePreview(raw)).toBe("📞 Call ended");
  });

  test("formats started call JSON into Call started", () => {
    const raw = JSON.stringify({ event: "started" });
    expect(formatMessagePreview(raw, "call_log")).toBe("📞 Call started");
  });

  test("formats missed call JSON into Missed call", () => {
    const raw = JSON.stringify({ event: "missed" });
    expect(formatMessagePreview(raw, "call_log")).toBe("📞 Missed call");
  });

  test("formats cancelled and declined call JSON", () => {
    expect(formatMessagePreview(JSON.stringify({ event: "cancelled" }), "call_log")).toBe("📞 Cancelled call");
    expect(formatMessagePreview(JSON.stringify({ event: "declined" }), "call_log")).toBe("📞 Call declined");
  });

  test("leaves normal message text unchanged", () => {
    expect(formatMessagePreview("Hello team!")).toBe("Hello team!");
    expect(formatMessagePreview("Let's meet at 3pm", "text")).toBe("Let's meet at 3pm");
  });

  test("handles empty and null inputs safely", () => {
    expect(formatMessagePreview(null)).toBe("");
    expect(formatMessagePreview(undefined)).toBe("");
    expect(formatMessagePreview("")).toBe("");
  });
});

describe("formatNotificationBody", () => {
  test("formats ended call payload into Call ended without raw JSON", () => {
    const raw = JSON.stringify({ event: "ended", durationSeconds: 229 });
    expect(formatNotificationBody(raw)).toBe("Call ended");
  });

  test("formats started call payload into Call started", () => {
    const raw = JSON.stringify({ event: "started" });
    expect(formatNotificationBody(raw)).toBe("Call started");
  });

  test("formats missed call payload into Missed call", () => {
    const raw = JSON.stringify({ event: "missed" });
    expect(formatNotificationBody(raw)).toBe("Missed call");
  });

  test("formats declined and cancelled payloads", () => {
    expect(formatNotificationBody(JSON.stringify({ event: "declined" }))).toBe("Call declined");
    expect(formatNotificationBody(JSON.stringify({ event: "cancelled" }))).toBe("Cancelled call");
  });

  test("preserves regular notification bodies", () => {
    expect(formatNotificationBody("You missed a call.")).toBe("You missed a call.");
    expect(formatNotificationBody("Horace White sent you a message.")).toBe("Horace White sent you a message.");
  });

  test("handles null or blank safely", () => {
    expect(formatNotificationBody(null)).toBe("");
    expect(formatNotificationBody("")).toBe("");
  });
});
