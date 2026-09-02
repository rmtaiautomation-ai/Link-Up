import { DashboardCard, EmptyState } from "./DashboardCard";
import { ChatIcon } from "@/components/icons";
import type { ChatPreview } from "@/lib/dashboard/types";

/**
 * Spec §7 — a preview of the future Chat module, not the Chat system itself. Read-only:
 * no compose box here, on purpose.
 */
export function RecentChats({ chats }: { chats: ChatPreview[] }) {
  return (
    <DashboardCard title="Recent Chats" icon={<ChatIcon />} action={{ href: "/chats", label: "View Chats" }}>
      {chats.length === 0 ? (
        <EmptyState>No recent conversations.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {chats.map((chat) => (
            <li
              key={chat.conversationId}
              className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-b-0 last:pb-0"
            >
              <span className="text-base font-medium">{chat.senderName ?? chat.title ?? "Conversation"}</span>
              {chat.body && <span className="truncate text-base text-muted">&ldquo;{chat.body}&rdquo;</span>}
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
