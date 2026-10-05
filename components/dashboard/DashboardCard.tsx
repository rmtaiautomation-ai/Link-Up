import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";

/**
 * The one card shape the home grid uses. The title and icon sit in a header row ABOVE
 * the visual box (matching the wireframe — a label over a card); the box itself holds
 * only the content. Every box is the same fixed size so the grid reads as one set, not
 * seven boxes of different heights.
 *
 * When a card has somewhere to go, the ENTIRE box is the link — not a small "View all"
 * text in the corner. A 320px box is a far easier target than a one-line link, which
 * matters here: this app is read by a 67-year-old with low vision (also why every card
 * gets a thick 6px border — see ACCENTS below). The border is one plain colour, the same
 * on all six cards — simple and easy to scan; only the small icon chip in the header
 * keeps a per-card identity colour.
 *
 * A Server Component on purpose: no client hooks (useId is client-only), so the heading
 * id is derived from the title text instead — deterministic, and unique within a page
 * whose card titles are themselves unique. The heading stays inside the <section> so it
 * still labels it (aria-labelledby) and so tests can scope to a card by its heading.
 */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * One identity colour per home card, used for the small icon chip only. Each token is
 * defined in app/globals.css for both themes and measured by tests/design/contrast.test.ts;
 * none of them reuse an existing status colour (danger/warning/success), so a card's
 * colour never reads as a system state. The card BORDER is not part of this — every card
 * shares the same plain accent-coloured border (see boxClassName below), per feedback:
 * six different border colours read as busy; one consistent colour is simpler and still
 * clearly visible.
 */
const ACCENTS = {
  meetings: { chipBg: "bg-card-meetings/15", chipText: "text-card-meetings" },
  notification: { chipBg: "bg-card-notification/15", chipText: "text-card-notification" },
  teams: { chipBg: "bg-card-teams/15", chipText: "text-card-teams" },
  followups: { chipBg: "bg-card-followups/15", chipText: "text-card-followups" },
  quotes: { chipBg: "bg-card-quotes/15", chipText: "text-card-quotes" },
  chats: { chipBg: "bg-card-chats/15", chipText: "text-card-chats" },
} as const;

export type CardAccent = keyof typeof ACCENTS;

export function DashboardCard({
  title,
  icon,
  accent,
  href,
  className = "",
  readAloudText,
  children,
}: {
  title: string;
  icon: ReactNode;
  /** One of the six home-card identity colours. Falls back to a neutral border if omitted. */
  accent?: CardAccent;
  /** When set, the whole card box is a link to this route — no separate "View" text. */
  href?: Route;
  className?: string;
  readAloudText?: string;
  children: ReactNode;
}) {
  const headingId = `dashboard-card-${slugify(title)}`;
  const palette = accent ? ACCENTS[accent] : null;

  // A 6px solid border as requested, shared by all six cards.
  const boxClassName = `mt-4 flex flex-1 flex-col gap-5 overflow-hidden rounded-[var(--radius-panel)] bg-surface-raised p-6 shadow-[var(--shadow-card)] sm:h-[22rem] ${
    palette ? "border-[6px] border-border" : "border-[6px] border-border"
  } ${href ? "transition-transform hover:-translate-y-0.5" : ""}`;

  return (
    <section aria-labelledby={headingId} className={`flex min-w-0 flex-col ${className}`}>
      <h2
        id={headingId}
        className="group relative flex min-w-0 items-center gap-3 text-2xl font-bold uppercase tracking-wide text-text pr-14"
      >
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
            palette ? `${palette.chipBg} ${palette.chipText}` : "bg-accent/10 text-accent"
          }`}
        >
          {icon}
        </span>
        <span className="truncate">{title}</span>
        {readAloudText && (
          <div className="absolute right-0 top-1/2 -translate-y-1/2 opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <ReadAloudButton textToRead={readAloudText} />
          </div>
        )}
      </h2>

      {href ? (
        <Link href={href} aria-label={`Open ${title}`} className={boxClassName}>
          {children}
        </Link>
      ) : (
        <div className={boxClassName}>{children}</div>
      )}
    </section>
  );
}

/** The consistent "nothing here yet" line for an empty section — never an empty box. */
export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="text-base text-muted">{children}</p>;
}
