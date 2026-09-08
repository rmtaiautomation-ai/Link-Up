import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { openDirectConversation } from "@/lib/chat/actions";

/**
 * `/chats/u/<userId>` — selecting a person in the People rail (spec §1, §31) lands
 * here, which opens (or reuses) the one-on-one conversation and redirects to the
 * canonical `/chats?c=<conversationId>` view. A plain server-rendered route rather than
 * a client click handler, matching how every other list-to-detail navigation in this
 * app works (People, Teams) — no JavaScript is required just to open a conversation.
 */
export default async function OpenDirectConversationPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const access = await getAccessState();
  if (access.kind !== "allowed") redirect("/chats");

  const result = await openDirectConversation(userId);
  if (!result.ok) redirect("/chats");

  redirect(`/chats?c=${result.conversationId}`);
}
