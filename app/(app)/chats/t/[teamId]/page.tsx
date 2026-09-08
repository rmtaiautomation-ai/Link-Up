import { redirect } from "next/navigation";
import { getAccessState } from "@/lib/auth/access";
import { openTeamConversation } from "@/lib/chat/actions";

/**
 * `/chats/t/<teamId>` — selecting a team in the Teams rail (spec §28) opens the team's
 * one shared conversation and redirects to `/chats?c=<conversationId>`. See
 * chats/u/[userId]/page.tsx for why this is a route rather than a client action.
 */
export default async function OpenTeamConversationPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  const access = await getAccessState();
  if (access.kind !== "allowed") redirect("/chats");

  const result = await openTeamConversation(teamId);
  if (!result.ok) redirect("/chats");

  redirect(`/chats?c=${result.conversationId}`);
}
