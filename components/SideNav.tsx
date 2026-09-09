"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BellIcon, SettingsIcon, UsersIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { PersonAvatar } from "@/components/PersonAvatar";

type Viewer = {
  userId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export function SideNav({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);

  // Live unread notification count & realtime subscription
  useEffect(() => {
    const supabase = createClient();
    let cleanupFn: (() => void) | undefined;

    async function setupNotifications() {
      // Initial count
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", viewer.userId)
        .is("read_at", null);

      setUnreadCount(count ?? 0);

      // Realtime subscription on notifications table
      const channel = supabase
        .channel(`sidenav_notifications:${viewer.userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${viewer.userId}`,
          },
          async () => {
            const { count: newCount } = await supabase
              .from("notifications")
              .select("id", { count: "exact", head: true })
              .eq("user_id", viewer.userId)
              .is("read_at", null);
            setUnreadCount(newCount ?? 0);
          },
        )
        .subscribe();

      cleanupFn = () => {
        void supabase.removeChannel(channel);
      };
    }

    void setupNotifications();

    return () => {
      cleanupFn?.();
    };
  }, [pathname, viewer.userId]);

  return (
    <nav
      id="side-bar"
      className="flex w-[68px] shrink-0 flex-col items-center justify-between border-r border-chat-border bg-[#000000] py-4 z-40 h-dvh"
    >
      <div className="flex flex-col items-center gap-6 w-full">
        <Link href="/" aria-label="Home" className="flex items-center justify-center text-chat-surface-fg">
          <Logo size={36} />
        </Link>

        <div className="flex flex-col items-center gap-4 w-full px-2">
          <Link
            href="/chats"
            aria-label="Chats"
            className={`flex h-12 w-12 items-center justify-center rounded-xl transition-colors ${
              pathname?.startsWith("/chats") ? "bg-chat-surface-fg/15 text-chat-surface-fg" : "text-chat-surface-muted hover:bg-chat-surface-fg/10"
            }`}
          >
            <span aria-hidden="true" className="text-xl">💬</span>
          </Link>

          <Link
            href="/notifications"
            id="side-nav-notifications"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            className={`relative flex h-12 w-12 items-center justify-center rounded-xl transition-colors ${
              pathname?.startsWith("/notifications") ? "bg-chat-surface-fg/15 text-chat-surface-fg" : "text-chat-surface-muted hover:bg-chat-surface-fg/10"
            }`}
          >
            <BellIcon />
            {unreadCount > 0 && (
              <span
                id="side-nav-unread-count"
                className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white shadow-xs"
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </Link>

          <Link
            href="/people"
            aria-label="Directory"
            className={`flex h-12 w-12 items-center justify-center rounded-xl transition-colors ${
              pathname?.startsWith("/people") || pathname?.startsWith("/teams") ? "bg-chat-surface-fg/15 text-chat-surface-fg" : "text-chat-surface-muted hover:bg-chat-surface-fg/10"
            }`}
          >
            <UsersIcon width={24} height={24} />
          </Link>
        </div>
      </div>

      <div className="flex flex-col items-center gap-4 w-full">
        <ThemeToggle />
        
        <Link
          href="/settings"
          aria-label="Settings"
          className={`flex h-12 w-12 items-center justify-center rounded-xl transition-colors ${
            pathname?.startsWith("/settings") ? "bg-chat-surface-fg/15 text-chat-surface-fg" : "text-chat-surface-muted hover:bg-chat-surface-fg/10"
          }`}
        >
          <SettingsIcon />
        </Link>
        
        <Link href="/settings" aria-label="Your Profile" className="mt-2 transition-transform hover:scale-105">
          <PersonAvatar name={viewer.fullName ?? viewer.email} email={viewer.email} avatarUrl={viewer.avatarUrl} size={36} />
        </Link>
      </div>
    </nav>
  );
}
