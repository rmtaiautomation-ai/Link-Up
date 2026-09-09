"use client";

import { usePathname } from "next/navigation";

export function AppFooter() {
  const pathname = usePathname();
  if (pathname?.startsWith("/chats")) return null;

  return (
    <footer className="border-t border-border px-6 py-6">
      <p className="mx-auto w-full max-w-4xl text-base text-muted">Robots Helper</p>
    </footer>
  );
}
