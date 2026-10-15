import "server-only";
import type { BookingEmailMessage } from "./template";

export class EmailSendError extends Error {
  constructor(public retryable: boolean, public code: string, public ambiguous = false) { super(code); }
}

export async function sendBookingEmail(message: BookingEmailMessage, apiKey: string, jobId: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `booking-email/${jobId}` },
      body: JSON.stringify(message),
    });
  } catch { throw new EmailSendError(true, "provider_network_error", true); }
  if (!response.ok) {
    throw new EmailSendError(response.status === 429 || response.status >= 500,
      `provider_http_${response.status}`, response.status >= 500);
  }
  let body: unknown;
  try { body = await response.json(); } catch { throw new EmailSendError(true, "provider_invalid_response", true); }
  if (!body || typeof body !== "object" || !("id" in body) || typeof body.id !== "string" || !body.id) {
    throw new EmailSendError(true, "provider_missing_id", true);
  }
  return body.id;
}
