import { memberDailyConference } from "@/lib/daily/access";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ meetingId: string }> }) {
  return memberDailyConference(request, (await context.params).meetingId);
}
