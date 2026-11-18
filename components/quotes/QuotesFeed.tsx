"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { MotivationalQuote } from "@/lib/quotes/types";
import type { OrgRole } from "@/lib/auth/roles";
import { PersonAvatar } from "@/components/PersonAvatar";
import { RoleBadge } from "@/components/RoleBadge";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { HeartIcon, PinIcon, TrashIcon, QuoteIcon } from "@/components/icons";
import { formatRelativeTime } from "@/lib/notifications/types";
import {
  deleteQuoteAction,
  toggleLikeQuoteAction,
  togglePinQuoteAction,
} from "@/lib/quotes/actions";

export function QuotesFeed({
  initialQuotes,
  viewerId,
  viewerRole,
}: {
  initialQuotes: MotivationalQuote[];
  viewerId: string;
  viewerRole: OrgRole;
}) {
  const router = useRouter();
  const [quotes, setQuotes] = useState<MotivationalQuote[]>(initialQuotes);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    setQuotes(initialQuotes);
  }, [initialQuotes]);

  const isAdmin = viewerRole === "primary_admin" || viewerRole === "administrator";

  const handleToggleLike = (quoteId: string) => {
    setError(null);
    setQuotes((prev) =>
      prev.map((q) => {
        if (q.id !== quoteId) return q;
        const nextLiked = !q.likedByViewer;
        const nextCount = nextLiked ? q.likesCount + 1 : Math.max(0, q.likesCount - 1);
        return { ...q, likedByViewer: nextLiked, likesCount: nextCount };
      }),
    );

    startTransition(async () => {
      const res = await toggleLikeQuoteAction(quoteId);
      if (!res.ok) {
        setError(res.error);
        // Rollback on failure
        setQuotes(initialQuotes);
      }
    });
  };

  const handleTogglePin = (quoteId: string, currentPinned: boolean) => {
    setError(null);
    const nextPinned = !currentPinned;
    setQuotes((prev) =>
      prev.map((q) => (q.id === quoteId ? { ...q, isPinned: nextPinned } : q)),
    );

    startTransition(async () => {
      const res = await togglePinQuoteAction(quoteId, nextPinned);
      if (!res.ok) {
        setError(res.error);
        setQuotes(initialQuotes);
      } else {
        router.refresh();
      }
    });
  };

  const handleDelete = (quoteId: string) => {
    if (!window.confirm("Are you sure you want to delete this quote?")) {
      return;
    }

    setError(null);
    setQuotes((prev) => prev.filter((q) => q.id !== quoteId));

    startTransition(async () => {
      const res = await deleteQuoteAction(quoteId);
      if (!res.ok) {
        setError(res.error);
        setQuotes(initialQuotes);
      } else {
        router.refresh();
      }
    });
  };

  if (quotes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-panel)] border-2 border-dashed border-border bg-surface-raised px-6 py-16 text-center shadow-[var(--shadow-card)]">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-accent/15 text-accent">
          <QuoteIcon width={32} height={32} />
        </div>
        <h3 className="text-xl font-bold text-text">No motivational quotes yet</h3>
        <p className="max-w-md text-base text-muted">
          Be the first to share an inspiring quote or encouraging message with the team!
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-control)] border border-danger/40 bg-danger/10 px-4 py-3 text-base font-medium text-danger"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col gap-5">
        {quotes.map((quote) => {
          const canDelete = viewerId === quote.authorId || isAdmin;
          const readAloudText = `Motivational quote posted by ${quote.authorName}: ${quote.content}.${
            quote.attribution ? ` Attributed to ${quote.attribution}.` : ""
          }`;

          return (
            <article
              key={quote.id}
              className={`group relative flex flex-col gap-5 rounded-[var(--radius-panel)] border-[3px] bg-surface-raised p-6 shadow-[var(--shadow-card)] transition-all ${
                quote.isPinned
                  ? "border-accent ring-1 ring-accent/30"
                  : "border-border hover:border-border-strong"
              }`}
            >
              {/* Header: Pin status badge & Read Aloud button */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  {quote.isPinned && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-sm font-bold text-accent">
                      <PinIcon width={16} height={16} />
                      Pinned Inspiration
                    </span>
                  )}
                </div>

                <ReadAloudButton
                  textToRead={readAloudText}
                  iconSize={20}
                  className="shrink-0"
                />
              </div>

              {/* Quote Content */}
              <div className="flex flex-col gap-2">
                <blockquote className="text-xl font-semibold leading-relaxed text-text sm:text-2xl">
                  “{quote.content}”
                </blockquote>
                {quote.attribution && (
                  <p className="text-base font-medium italic text-muted">
                    — {quote.attribution}
                  </p>
                )}
              </div>

              {/* Footer: Author Info & Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
                {/* Author Info */}
                <div className="flex items-center gap-3 min-w-0">
                  <PersonAvatar
                    name={quote.authorName}
                    email={quote.authorEmail}
                    avatarUrl={quote.authorAvatarUrl}
                    size={40}
                  />
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="truncate text-base font-bold text-text">
                      {quote.authorName}
                    </span>
                    {quote.authorRole && <RoleBadge role={quote.authorRole} />}
                    <span className="text-sm font-medium text-muted">
                      · {formatRelativeTime(quote.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Right Action Buttons */}
                <div className="flex items-center gap-2">
                  {/* Inspire / Like Button */}
                  <button
                    type="button"
                    onClick={() => handleToggleLike(quote.id)}
                    aria-label={`${quote.likedByViewer ? "Unlike quote" : "Inspire quote"}. ${
                      quote.likesCount
                    } inspirations.`}
                    title={quote.likedByViewer ? "Remove inspiration" : "Inspire"}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-base font-semibold transition-all ${
                      quote.likedByViewer
                        ? "border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400"
                        : "border-border bg-surface text-muted hover:border-text hover:text-text"
                    }`}
                  >
                    <HeartIcon
                      filled={quote.likedByViewer}
                      width={20}
                      height={20}
                      className={quote.likedByViewer ? "text-rose-500" : "text-current"}
                    />
                    <span className="tabular-nums">{quote.likesCount}</span>
                  </button>

                  {/* Pin / Unpin Button (Admin Only) */}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleTogglePin(quote.id, quote.isPinned)}
                      aria-label={quote.isPinned ? "Unpin quote from top" : "Pin quote to top"}
                      title={quote.isPinned ? "Unpin" : "Pin to top"}
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] border p-2 text-base transition-all ${
                        quote.isPinned
                          ? "border-accent bg-accent/20 text-accent"
                          : "border-border bg-surface text-muted hover:border-text hover:text-text"
                      }`}
                    >
                      <PinIcon width={20} height={20} />
                    </button>
                  )}

                  {/* Delete Button (Author or Admin) */}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(quote.id)}
                      aria-label="Delete quote"
                      title="Delete quote"
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface p-2 text-muted transition-all hover:border-danger hover:bg-danger/10 hover:text-danger"
                    >
                      <TrashIcon width={20} height={20} />
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
