"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { BellIcon, SettingsIcon } from "@/components/icons";
import { playReceiveSound } from "@/lib/chat/sounds";
import { createClient } from "@/lib/supabase/client";
import { signOut } from "@/lib/auth/actions";

type Viewer = {
  userId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
};

/**
 * The app's shared top bar:
 * Brand mark and Title on the left.
 * Theme toggle, Notifications, Settings, and Logout on the right.
 */
export function TopNav({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);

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
          async (payload) => {
            const { count: newCount } = await supabase
              .from("notifications")
              .select("id", { count: "exact", head: true })
              .eq("user_id", viewer.userId)
              .is("read_at", null);
            setUnreadCount(newCount ?? 0);
            
            if (payload.eventType === "INSERT") {
              playReceiveSound();
            }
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

  // Hide topnav in actual meeting rooms (e.g. /meetings/12345) but NOT on /meetings/clients pages
  if (pathname?.startsWith("/meetings/") && !pathname.startsWith("/meetings/clients")) return null;

  return (
    <header
      id="top-bar"
      className="shrink-0 z-40 h-16 w-full border-b border-border bg-surface-raised shadow-[var(--shadow-card)]"
    >
      <div className="mx-auto flex h-full w-full max-w-7xl items-center justify-between px-6">
        {/* Left Side */}
        <Link href="/" className="flex items-center gap-4 hover:opacity-80 transition-opacity">
          <Logo size={36} />
          <span className="text-xl font-semibold text-text">Team Dashboard</span>
        </Link>

        {/* Right Side */}
        <div className="flex items-center gap-3">
          <ThemeToggle />
          
          <div className="relative">
            <button
              id="top-nav-notifications"
              aria-label={
                unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"
              }
              onClick={() => setDropdownOpen((prev) => !prev)}
              className="relative flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-text hover:text-surface hover:border-text transition-all duration-200"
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
            </button>
            
            {dropdownOpen && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => setDropdownOpen(false)} 
                />
                <div className="absolute right-0 top-14 w-[360px] z-50">
                  <NotificationDropdown 
                    viewerId={viewer.userId} 
                    onClose={() => setDropdownOpen(false)} 
                  />
                </div>
              </>
            )}
          </div>
          
          <Link
            href="/settings"
            aria-label="Settings"
            className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-muted hover:bg-text hover:text-surface hover:border-text transition-all duration-200"
          >
            <SettingsIcon />
          </Link>

          <form action={signOut}>
            <button
              type="submit"
              className="flex h-11 items-center justify-center rounded-[var(--radius-control)] border border-border px-4 font-medium text-muted hover:bg-text hover:text-surface hover:border-text transition-all duration-200"
            >
              Log out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
