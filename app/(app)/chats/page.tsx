import Link from "next/link";
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { getChatPeople, getChatTeams, getConversationInfo, getConversationMessages } from "@/lib/chat/queries";
import { ChatRails } from "./ChatRails";
import { ConversationView } from "./ConversationView";

export const metadata: Metadata = { title: "Chats" };

/**
 * The Chat screen — Module 4 (spec §2, §4). People and Teams rails on the left, the
 * conversation box on the right. `c` in the URL is the selected conversation's id, set
 * by the resolver routes at chats/u/[userId] and chats/t/[teamId].
 *
 * This page intentionally does NOT use the shared shell's old max-w-4xl container (see
 * app/(app)/layout.tsx) — the conversation box needs roughly 70% of the screen at
 * desktop widths (spec §33), which the 896px shell cap could never reach.
 *
 * Below `lg`, only one of the rails or the conversation shows at a time (spec §32's
 * "simple navigation mechanism") — plain CSS visibility, no drawer JavaScript needed.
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

  const conversation = conversationId
    ? await getConversationInfo(conversationId, viewer.userId)
    : null;
  const messages = conversation ? await getConversationMessages(conversation.id, viewer.userId) : [];

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> Home
      </Link>

      <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row">
        <div className={conversation ? "hidden lg:block" : "block"}>
          <ChatRails people={people} teams={teams} />
        </div>

        <div className={`min-h-0 min-w-0 flex-1 flex-col lg:max-w-[1100px] ${conversation ? "flex" : "hidden lg:flex"}`}>
          {conversation ? (
            <ConversationView
              key={conversation.id}
              conversationId={conversation.id}
              title={conversation.title}
              kind={conversation.kind}
              viewerId={viewer.userId}
              viewerName={viewer.fullName ?? viewer.email}
              initialMessages={messages}
              canDeleteAny={membership.permissions.includes("messages.delete_any")}
              canReadAloud={membership.permissions.includes("accessibility.read_aloud")}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border-2 border-dashed border-border-strong bg-surface px-6 py-16 text-center">
              <p className="text-lg text-muted">Select a person or team to start chatting.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
