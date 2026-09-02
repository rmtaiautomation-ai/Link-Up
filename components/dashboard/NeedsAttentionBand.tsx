import type { ComponentType } from "react";
import { BellIcon, CheckCircleIcon, MeetingIcon } from "@/components/icons";
import type { AttentionItem } from "@/lib/dashboard/types";

const KIND_ICON: Record<AttentionItem["kind"], ComponentType<{ className?: string }>> = {
  meeting_soon: MeetingIcon,
  new_booking: BellIcon,
  follow_up_due: CheckCircleIcon,
};

/**
 * Spec §4 — deliberately simple: three plain rules computed in lib/dashboard/overview.ts,
 * not a scoring engine. An empty list is the "You're all caught up" state, not a
 * fallback — the normal sections still render underneath either way.
 */
export function NeedsAttentionBand({ items }: { items: AttentionItem[] }) {
  return (
    <section
      aria-labelledby="needs-attention-heading"
      className="rounded-[var(--radius-panel)] border border-border-strong bg-surface-raised p-5 shadow-[var(--shadow-card)]"
    >
      <h2 id="needs-attention-heading" className="text-lg font-semibold tracking-tight">
        Needs Attention
      </h2>

      {items.length === 0 ? (
        <p className="mt-2 text-lg font-medium text-success">You&apos;re all caught up.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2.5">
          {items.map((item) => {
            const KindIcon = KIND_ICON[item.kind];
            return (
              <li key={`${item.kind}-${item.id}`} className="flex items-center gap-2.5 text-base">
                <span aria-hidden="true" className="text-muted">
                  <KindIcon />
                </span>
                {item.label}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
