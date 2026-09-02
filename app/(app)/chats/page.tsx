import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { ComingSoon } from "@/components/ComingSoon";
import { ChatIcon } from "@/components/icons";

export const metadata: Metadata = { title: "Chats" };

/**
 * Placeholder route — Module 2 builds the Recent Chats Dashboard preview only.
 * The Chat module (sending, reactions, realtime) is a later module (spec §7/§20).
 */
export default async function ChatsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  return (
    <ComingSoon
      title="Chats"
      description="The full Chat system arrives in a later module."
      icon={<ChatIcon />}
    />
  );
}
