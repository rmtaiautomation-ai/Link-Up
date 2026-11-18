"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { createQuoteAction } from "@/lib/quotes/actions";

export function QuoteComposer() {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [attribution, setAttribution] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);
    setSuccess(false);

    try {
      const result = await createQuoteAction({
        content: content.trim(),
        attribution: attribution.trim() || null,
      });

      if (!result.ok) {
        setError(result.error);
      } else {
        setContent("");
        setAttribution("");
        setSuccess(true);
        router.refresh();
        setTimeout(() => setSuccess(false), 4000);
      }
    } catch (err) {
      console.error("[QuoteComposer] error:", err);
      setError("An unexpected error occurred while posting your quote.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section aria-label="Post a motivational quote" className="w-full">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-5 rounded-[var(--radius-panel)] border-2 border-border bg-surface-raised p-6 shadow-[var(--shadow-card)]"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-bold text-text">Post Motivation</h2>
          <p className="text-base text-muted">
            Share an uplifting thought, quote, or encouragement with your team.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-control)] border border-danger/40 bg-danger/10 px-4 py-3 text-base font-medium text-danger"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="rounded-[var(--radius-control)] border border-success/40 bg-success/10 px-4 py-3 text-base font-medium text-success"
          >
            Motivational quote posted successfully!
          </div>
        )}

        {/* Content Field */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor="quote-content" className="text-base font-semibold text-text">
              Motivational Quote or Message <span className="text-danger">*</span>
            </label>
            <span className="text-sm font-medium text-muted tabular-nums">
              {content.length}/1000
            </span>
          </div>
          <textarea
            id="quote-content"
            name="content"
            rows={3}
            maxLength={1000}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Type an inspiring message, lesson, or quote to motivate the team..."
            className="w-full rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 py-3 text-base text-text placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        {/* Attribution Field */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor="quote-attribution" className="text-base font-semibold text-text">
              Author / Source <span className="text-sm font-normal text-muted">(Optional)</span>
            </label>
            <span className="text-sm font-medium text-muted tabular-nums">
              {attribution.length}/150
            </span>
          </div>
          <input
            id="quote-attribution"
            type="text"
            name="attribution"
            maxLength={150}
            value={attribution}
            onChange={(e) => setAttribution(e.target.value)}
            placeholder="e.g. Maya Angelou, Steve Jobs, or leave blank if yourself"
            className="min-h-12 w-full rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 text-base text-text placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        {/* Action Button */}
        <div className="flex items-center justify-end pt-1">
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting || !content.trim()}
            className="min-h-12 min-w-[140px]"
          >
            {isSubmitting ? "Posting..." : "Post Motivation"}
          </Button>
        </div>
      </form>
    </section>
  );
}
