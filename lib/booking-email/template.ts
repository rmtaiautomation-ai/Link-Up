export type BookingEmailMessage = {
  from: string; to: string[]; reply_to?: string; subject: string; html: string; text: string;
};
export type EmailAppointment = {
  clientName: string; title: string; startsAt: string; endsAt: string | null; timezone: string | null; bookingUid: string;
};
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export function buildBookingEmail(appointment: EmailAppointment, options: {
  kind: "confirmation" | "updated"; siteUrl: string; from: string; to: string; replyTo?: string;
}): BookingEmailMessage {
  const start = new Date(appointment.startsAt);
  if (!Number.isFinite(start.getTime())) throw new Error("Invalid appointment time.");
  let zone = appointment.timezone || "UTC";
  try { new Intl.DateTimeFormat("en", { timeZone: zone }).format(start); } catch { zone = "UTC"; }
  const format = new Intl.DateTimeFormat("en", { timeZone: zone, dateStyle: "full", timeStyle: "short" });
  const when = `${format.format(start)} (${zone})`;
  const joinUrl = new URL(`/guest/meeting/${encodeURIComponent(appointment.bookingUid)}`, options.siteUrl).href;
  const updated = options.kind === "updated";
  const heading = updated ? "Your meeting details have changed" : "Thank you for booking with Robots Helper";
  const intro = updated ? "Here are your updated appointment details and current meeting link." : "Your appointment is booked. Here are your meeting details and guest link.";
  const text = `Hi ${appointment.clientName},\n\n${intro}\n\n${appointment.title}\n${when}\nBooking reference: ${appointment.bookingUid}\n\nJoin meeting: ${joinUrl}\n\nOpen the link at your appointment time. You may wait until your host admits you.\n\nRobots Helper`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f5f7fa;color:#182230;font:16px/1.6 Arial,sans-serif"><main style="max-width:600px;margin:24px auto;padding:32px;background:#fff;border:1px solid #d4dce5;border-radius:12px"><p style="font-weight:bold">Robots Helper</p><h1 style="font-size:26px;line-height:1.3">${heading}</h1><p>Hi ${escape(appointment.clientName)},</p><p>${intro}</p><h2 style="font-size:20px">${escape(appointment.title)}</h2><p>${escape(when)}</p><p style="overflow-wrap:anywhere">Booking reference: ${escape(appointment.bookingUid)}</p><p style="margin:28px 0"><a href="${escape(joinUrl)}" style="display:inline-block;padding:12px 24px;border-radius:6px;background:#155eef;color:#fff;text-decoration:none;font-weight:bold">Join meeting</a></p><p>Open the link at your appointment time. You may wait until your host admits you.</p><p>If the button does not open, use this link:<br><a style="overflow-wrap:anywhere" href="${escape(joinUrl)}">${escape(joinUrl)}</a></p></main></body></html>`;
  return { from: options.from, to: [options.to], ...(options.replyTo ? { reply_to: options.replyTo } : {}),
    subject: (updated ? "Updated appointment: " : "Your appointment: ") + appointment.title.replace(/[\r\n]/g, " "), html, text };
}
