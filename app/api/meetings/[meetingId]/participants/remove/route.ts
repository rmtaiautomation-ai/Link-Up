import { removeDailyParticipant } from "@/lib/daily/moderation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ meetingId: string }> }) {
  return removeDailyParticipant(request, (await context.params).meetingId);
}
