import Link from "next/link";
import { getAccessState } from "@/lib/auth/access";
import { incomingCallStillRinging } from "@/lib/push/incoming";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Incoming call" };
export default async function IncomingCallPage({ searchParams }: { searchParams: Promise<{ call?: string }> }) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;
  const ringing = await incomingCallStillRinging((await searchParams).call, access.viewer.userId);
  return <div className="mx-auto flex max-w-xl flex-col gap-5 p-5">
    <h1 className="text-2xl font-semibold">{ringing ? "Incoming LinkUp call" : "Check your calls"}</h1>
    <p className="text-lg">{ringing ? "Use the incoming-call banner to answer or decline. The meeting opens separately, as usual."
      : "This call is no longer ringing, or is unavailable for this signed-in account. Open Chats to check your call history."}</p>
    <Link href="/chats" className="inline-flex min-h-12 items-center self-start rounded-[var(--radius-control)] bg-accent px-5 font-semibold text-accent-fg">Open Chats</Link>
  </div>;
}
