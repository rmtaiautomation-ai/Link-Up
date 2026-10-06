
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { getChatPeople, getChatTeams, getConversationInfo, getConversationMessages } from "@/lib/chat/queries";
import { ChatShell } from "./ChatShell";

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

  // If the URL already has a conversation id (bookmark, refresh, or redirect from
  // the /chats/u/ and /chats/t/ resolver routes), pre-load it server-side so the
  // page doesn't flash an empty state before the client hydrates.
  let initialConversation: {
    id: string;
    title: string;
    kind: "direct" | "team";
    targetId?: string;
    messages: Awaited<ReturnType<typeof getConversationMessages>>;
  } | null = null;

  if (conversationId) {
    const info = await getConversationInfo(conversationId, viewer.userId);
    if (info) {
      const messages = await getConversationMessages(info.id, viewer.userId);
      initialConversation = {
        id: info.id,
        title: info.title,
        kind: info.kind,
        targetId: info.targetId,
        messages,
      };
    }
  }

  return (
    <ChatShell
      people={people}
      teams={teams}
      viewerId={viewer.userId}
      viewerName={viewer.fullName ?? viewer.email}
      canDeleteAny={
        membership.role === "primary_admin" ||
        viewer.email === "robotshelper@gmail.com" ||
        viewer.email === "mike.robotshelper@gmail.com" ||
        membership.permissions.includes("messages.delete_any")
      }
      canReadAloud={
        membership.role === "primary_admin" ||
        viewer.email === "robotshelper@gmail.com" ||
        viewer.email === "mike.robotshelper@gmail.com" ||
        membership.permissions.includes("accessibility.read_aloud")
      }
      canSaveToDrive={
        membership.role === "primary_admin" ||
        viewer.email === "robotshelper@gmail.com" ||
        viewer.email === "mike.robotshelper@gmail.com" ||
        membership.permissions.includes("chat.save_to_drive")
      }
      initialConversation={initialConversation}
    />
  );
}

