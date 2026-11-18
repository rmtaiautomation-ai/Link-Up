import Link from "next/link";
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { getQuotes } from "@/lib/quotes/queries";
import { QuoteComposer } from "@/components/quotes/QuoteComposer";
import { QuotesFeed } from "@/components/quotes/QuotesFeed";

export const metadata: Metadata = {
  title: "Quotes — Team Motivation",
  description: "Share and read motivational quotes and team encouragement.",
};

export default async function QuotesPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null;

  const quotes = await getQuotes(access.membership.orgId, access.viewer.userId);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> Home
      </Link>

      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight text-text">
          Quotes — Team Motivation
        </h1>
        <p className="text-base text-muted">
          Share and read daily motivation, encouragement, and inspiration with the team.
        </p>
      </header>

      <QuoteComposer />

      <QuotesFeed
        initialQuotes={quotes}
        viewerId={access.viewer.userId}
        viewerRole={access.membership.role}
      />
    </div>
  );
}
