import { guestDailyConference } from "@/lib/daily/access";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ bookingUid: string }> }) {
  return guestDailyConference(request, (await context.params).bookingUid);
}
