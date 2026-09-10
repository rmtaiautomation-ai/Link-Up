"use client";

import { usePathname } from "next/navigation";
import { AppFooter } from "@/components/AppFooter";

export function AppMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isChat = pathname?.startsWith("/chats");

  return (
    <main
      id="main"
      className={`flex flex-1 min-w-0 flex-col ${
        isChat ? "overflow-hidden p-0" : "overflow-y-auto px-6 py-8"
      }`}
    >
      {children}
      <AppFooter />
    </main>
  );
}
