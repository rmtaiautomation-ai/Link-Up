import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { getChatPeople, getChatTeams, getConversationInfo, getConversationMessages } from "@/lib/chat/queries";
import { ChatShell } from "./ChatShell";
import { canUseReadAloud, hasPrimaryAdminOrPermission } from "@/lib/auth/permissions";

export const metadata: Metadata = { title: "Chats" };

/**
 * The Chat screen — Module 4 (spec §2, §4). People and Teams rails on the left, the
 * conversation box on the right. `c` in the URL is the selected conversation's id, set
 * by the resolver routes at chats/u/[userId] and chats/t/[teamId].
 *
 * The server component fetches sidebar data (people + teams) and, if a conversation id
 * is present in the URL, its info and messages. Everything is then handed to ChatShell,
 * a client component that manages conversation selection entirely in React state — no
 * full-page reloads when switching between people/teams.
 *
 * Below `sm` (640px, i.e. phones), only one of the rails or the conversation shows at
 * a time. On laptops and above, both are always visible side by side.
 */
export default async function ChatsPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { membership, viewer } = access;
  const { c: conversationId } = await searchParams;

  const [people, teams] = await Promise.all([
    getChatPeople(membership.orgId, viewer.userId),
    getChatTeams(viewer.userId),
  ]);

  type LoadedConversation = {
    id: string;
    title: string;
    kind: "direct" | "team";
    targetId?: string;
    messages: Awaited<ReturnType<typeof getConversationMessages>>;
  };

  let initialConversation: LoadedConversation | null = null;

  if (conversationId) {
    const [info, messages] = await Promise.all([
      getConversationInfo(conversationId, viewer.userId),
      getConversationMessages(conversationId, viewer.userId),
    ]);
    if (info) {
      initialConversation = {
        id: info.id,
        title: info.title,
        kind: info.kind,
        targetId: info.targetId,
        messages,
      };
    }
  }

  // Pre-cache the #1 top person's conversation on the server so clicking the most
  // recent person on top opens in 0ms without waiting for a client round-trip.
  const initialPreloadedConversations: LoadedConversation[] = [];
  const topPerson = people.find((p) => p.conversationId && p.conversationId !== conversationId);
  if (topPerson?.conversationId) {
    const topMessages = await getConversationMessages(topPerson.conversationId, viewer.userId);
    initialPreloadedConversations.push({
      id: topPerson.conversationId,
      title: topPerson.name,
      kind: "direct",
      targetId: topPerson.userId,
      messages: topMessages,
    });
  }

  return (
    <ChatShell
      people={people}
      teams={teams}
      viewerId={viewer.userId}
      viewerName={viewer.fullName ?? viewer.email}
      canDeleteAny={
        hasPrimaryAdminOrPermission(membership, "messages.delete_any")
      }
      canReadAloud={canUseReadAloud(membership)}
      canSaveToDrive={
        hasPrimaryAdminOrPermission(membership, "chat.save_to_drive")
      }
      initialConversation={initialConversation}
      initialPreloadedConversations={initialPreloadedConversations}
    />
  );
}
