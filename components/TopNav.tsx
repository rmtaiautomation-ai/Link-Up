"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BellIcon, SettingsIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { PersonAvatar } from "@/components/PersonAvatar";

type Viewer = {
  userId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
};

/**
 * The app's shared top bar:
 * Brand mark, Theme toggle, Notifications (with live unread badge), and Settings.
 */
export function TopNav({ viewer }: { viewer: Viewer }) {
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
        .channel(`topnav_notifications:${viewer.userId}`)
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
    <header
      id="top-bar"
      className="shrink-0 z-40 h-16 w-full border-b border-border bg-surface-raised shadow-[var(--shadow-card)]"
    >
      <div className="mx-auto flex h-full w-full max-w-4xl items-center gap-3 px-6">
        <Logo size={36} />
        <ThemeToggle />
        <Link
          href="/notifications"
          id="top-nav-notifications"
          aria-label={
            unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"
          }
          className="relative flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-surface hover:text-text"
        >
          <BellIcon />
          {unreadCount > 0 && (
            <span
              id="top-nav-unread-count"
              className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white shadow-xs"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-surface hover:text-text"
        >
          <SettingsIcon />
        </Link>
        <Link href="/settings" aria-label="Your Profile" className="transition-transform hover:scale-105">
          <PersonAvatar name={viewer.fullName ?? viewer.email} email={viewer.email} avatarUrl={viewer.avatarUrl} size={36} />
        </Link>
      </div>
    </header>
  );
}
