import type { ReactNode } from "react";
import type { Client } from "@/lib/clients/types";
import type { CompanyResearchView } from "@/lib/baserow/display";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { safeCompanyWebsite } from "@/lib/baserow/display";
import { ClientPipelineControls } from "@/components/clients/ClientPipelineControls";

function valueOrFallback(value: string | null | undefined) {
  return value?.trim() ? value : "Not provided";
}

function displayList(values: (string | null | undefined)[]) {
  const unique = [...new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))];
  return unique.length ? unique.join(" · ") : "Not provided";
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border-b border-border/70 pb-3 last:border-b-0">
      <dt className="text-xs font-bold uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-text">{children}</dd>
    </div>
  );
}

export function ClientProfileOverview({
  client,
  research,
}: {
  client: Client;
  research: CompanyResearchView | null;
}) {
  const companyName = research?.fields.company_name || client.companyName;
  const contactTitles = displayList(research?.contacts.map((contact) => contact.title) ?? []);
  const offers = displayList(research?.outreach.map((item) => item.offer) ?? []);
  const website = safeCompanyWebsite(research?.fields.website_url ?? null);

  return (
    <section aria-labelledby="client-details-heading" className="rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:p-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b border-border pb-4">
        <div>
          <h2 id="client-details-heading" className="text-xl font-bold text-text">Client and company details</h2>
          <p className="mt-1 text-sm text-muted">Booking contact and company research values are labeled separately.</p>
        </div>
        {research?.matchStatus && (
          <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold capitalize text-muted">
            Company match: {research.matchStatus.replaceAll("_", " ")}
          </span>
        )}
      </header>

      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
        {/* Row 1: Company & Industry */}
        <Field label="Company name">{valueOrFallback(companyName)}</Field>
        <Field label="Industry">{valueOrFallback(null)}</Field>

        {/* Row 2: Contact & Title */}
        <Field label="Booking contact">{client.name}</Field>
        <Field label="Research contact title(s)">{contactTitles}</Field>

        {/* Row 3: City & State */}
        <Field label="City">{valueOrFallback(research?.fields.city)}</Field>
        <Field label="State / region">{valueOrFallback(research?.fields.region)}</Field>

        {/* Row 4: Country & Website */}
        <Field label="Country">{valueOrFallback(research?.fields.country)}</Field>
        <Field label="Website">
          {website ? (
            <a href={website} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
              {research?.fields.website_url}
            </a>
          ) : (
            valueOrFallback(research?.fields.website_url)
          )}
        </Field>

        {/* Row 5: Phone Numbers */}
        <Field label="Booking contact phone">{valueOrFallback(client.phone)}</Field>
        <Field label="Company phone">{valueOrFallback(research?.fields.company_phone)}</Field>

        {/* Row 6: Emails */}
        <Field label="Booking contact email">
          <a href={`mailto:${client.email}`} className="text-accent underline-offset-2 hover:underline">
            {client.email}
          </a>
        </Field>
        <Field label="Company email">{valueOrFallback(research?.fields.company_email)}</Field>

        {/* Row 7: Outreach & Sourcing */}
        <Field label="Offer(s)">{offers}</Field>
        <Field label="Company match status">
          {research?.matchStatus ? research.matchStatus.replaceAll("_", " ") : "Not started"}
        </Field>

        {/* Row 8: Editable Pipeline Stage & Outcome Controls */}
        <ClientPipelineControls client={client} variant="inline" />
      </dl>
    </section>
  );
}

export function ClientCompanyProfile({ research }: { research: CompanyResearchView | null }) {
  const text = research?.fields.profile_summary || research?.preparedSummary || research?.fields.about_text || "";
  const source = research?.profileSourceKind === "website" ? "Company website" : research?.profileSourceKind === "baserow" ? "Baserow" : null;
  const profileError = research?.profileError;

  return (
    <section aria-labelledby="company-profile-heading" className="flex min-w-0 flex-col rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <h2 id="company-profile-heading" className="text-xl font-bold text-text">Profile</h2>
          {text && <ReadAloudButton textToRead={`Company profile. ${text}`} iconSize={20} />}
        </div>
        {research?.profileStatus && <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold capitalize text-muted">{research.profileStatus.replaceAll("_", " ")}</span>}
      </header>

      {text ? (
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-text">{text}</p>
      ) : (
        <p className="text-sm text-muted">No company profile summary is available.</p>
      )}

      {research?.fields.about_text && research.fields.profile_summary && (
        <div className="mt-4 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-text">About the company</h3>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-text">{research.fields.about_text}</p>
        </div>
      )}

      <div className="mt-auto pt-4 text-xs text-muted">
        {source && <p>Source: {source}</p>}
        {research?.profileRetrievedAt && <p>Retrieved: {new Date(research.profileRetrievedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</p>}
        {profileError && <p className="mt-2">The latest profile attempt did not finish. Saved text remains available in company research.</p>}
      </div>
    </section>
  );
}
