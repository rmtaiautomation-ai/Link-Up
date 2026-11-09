import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible } from "next/font/google";
import "./globals.css";
import { PwaWorkerRegistration } from "@/components/pwa/ServiceWorkerRegistration";

const atkinson = Atkinson_Hyperlegible({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: {
    default: "LinkUp",
    template: "%s · LinkUp",
  },
  description: "LinkUp — your team workspace.",
  applicationName: "LinkUp",
  appleWebApp: { capable: true, title: "LinkUp", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1116" },
  ],
};

/**
 * Applies the theme before first paint so a choice never flashes the other mode.
 *
 * The app defaults to dark: <html> is server-rendered with data-theme="dark", and this
 * script only overrides that when the user has explicitly chosen otherwise — "light"
 * pins light, "system" removes the attribute so the OS `prefers-color-scheme` decides,
 * and anything else (including no stored value) keeps the dark default.
 */
const themeInitScript = `try{var t=localStorage.getItem("rh-theme");if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t)}else if(t==="system"){document.documentElement.removeAttribute("data-theme")}}catch(e){}`;

/**
 * A skip link is the only way a keyboard user reaches the content without tabbing
 * through the whole header on every page.
 */
function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent focus:px-4 focus:py-3 focus:text-base focus:font-medium focus:text-accent-fg"
    >
      Skip to content
    </a>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={atkinson.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <SkipLink />
        <PwaWorkerRegistration />
        {children}
      </body>
    </html>
  );
}
