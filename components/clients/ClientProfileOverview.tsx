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

function Field({
  label,
  spokenValue,
  children,
}: {
  label: string;
  spokenValue?: string;
  children: ReactNode;
}) {
  const textToSpeak = spokenValue ?? (typeof children === "string" ? children : "Not provided");

  return (
    <div className="group flex min-w-0 items-center justify-between gap-3 rounded-[var(--radius-control)] border-4 border-border bg-surface px-4 py-3 transition-colors hover:border-focus/60">
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-bold uppercase tracking-wider text-muted">{label}</dt>
        <dd className="mt-1 break-words text-sm font-semibold text-text">{children}</dd>
      </div>
      <ReadAloudButton textToRead={`${label}: ${textToSpeak}`} iconSize={18} />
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
  const matchStatusText = research?.matchStatus ? research.matchStatus.replaceAll("_", " ") : "Not started";
  const stageText = client.pipelineStage.replaceAll("_", " ");
  const outcomeText = client.outcome ? client.outcome.replaceAll("_", " ") : "None";

  const clientSectionSpeech = [
    "Client and Pipeline.",
    `Company name: ${valueOrFallback(companyName)}.`,
    `Booking contact: ${client.name}.`,
    `Research contact titles: ${contactTitles}.`,
    `Offers: ${offers}.`,
    `Booking contact phone: ${valueOrFallback(client.phone)}.`,
    `Booking contact email: ${client.email}.`,
    `Pipeline stage: ${stageText}.`,
    `Client outcome: ${outcomeText}.`,
  ].join(" ");

  const companySectionSpeech = [
    "Company Details.",
    `Industry: ${valueOrFallback(null)}.`,
    `City: ${valueOrFallback(research?.fields.city)}.`,
    `State or region: ${valueOrFallback(research?.fields.region)}.`,
    `Country: ${valueOrFallback(research?.fields.country)}.`,
    `Company phone: ${valueOrFallback(research?.fields.company_phone)}.`,
    `Company email: ${valueOrFallback(research?.fields.company_email)}.`,
    `Website: ${valueOrFallback(research?.fields.website_url)}.`,
    `Company match status: ${matchStatusText}.`,
  ].join(" ");

  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
      <section aria-labelledby="client-details-heading" className="flex min-w-0 flex-col rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:p-6">
        <header className="mb-5 border-b border-border pb-4">
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 id="client-details-heading" className="text-xl font-bold text-text">Client &amp; Pipeline</h2>
              <ReadAloudButton textToRead={clientSectionSpeech} iconSize={20} hoverOnly={false} />
            </div>
          </div>
          <p className="mt-1 text-sm text-muted">Booking contact and pipeline controls.</p>
        </header>

        <dl className="flex flex-col gap-7">
          <Field label="Company name">{valueOrFallback(companyName)}</Field>
          <Field label="Booking contact">{client.name}</Field>
          <Field label="Research contact title(s)">{contactTitles}</Field>
          <Field label="Offer(s)">{offers}</Field>
          <Field label="Booking contact phone">{valueOrFallback(client.phone)}</Field>
          <Field label="Booking contact email" spokenValue={client.email}>
            <a href={`mailto:${client.email}`} className="text-accent underline-offset-2 hover:underline">
              {client.email}
            </a>
          </Field>
          <ClientPipelineControls client={client} variant="inline" />
        </dl>
      </section>

      <section aria-labelledby="company-details-heading" className="flex min-w-0 flex-col rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:p-6">
        <header className="mb-5 border-b border-border pb-4">
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 id="company-details-heading" className="text-xl font-bold text-text">Company Details</h2>
              <ReadAloudButton textToRead={companySectionSpeech} iconSize={20} hoverOnly={false} />
            </div>
            {research?.matchStatus && (
              <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold capitalize text-muted">
                Company match: {research.matchStatus.replaceAll("_", " ")}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">Location and company research details.</p>
        </header>

        <dl className="flex flex-col gap-7">
          <Field label="Industry">{valueOrFallback(null)}</Field>
          <Field label="City">{valueOrFallback(research?.fields.city)}</Field>
          <Field label="State / region">{valueOrFallback(research?.fields.region)}</Field>
          <Field label="Country">{valueOrFallback(research?.fields.country)}</Field>
          <Field label="Company phone">{valueOrFallback(research?.fields.company_phone)}</Field>
          <Field label="Company email">{valueOrFallback(research?.fields.company_email)}</Field>
          <Field label="Website" spokenValue={valueOrFallback(research?.fields.website_url)}>
            {website ? (
              <a href={website} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
                {research?.fields.website_url}
              </a>
            ) : (
              valueOrFallback(research?.fields.website_url)
            )}
          </Field>
          <Field label="Company match status">
            {research?.matchStatus ? research.matchStatus.replaceAll("_", " ") : "Not started"}
          </Field>
        </dl>
      </section>
    </div>
  );
}

export function ClientCompanyProfile({ research }: { research: CompanyResearchView | null }) {
  const text = research?.fields.profile_summary || research?.preparedSummary || research?.fields.about_text || "";
  const source = research?.profileSourceKind === "website" ? "Company website" : research?.profileSourceKind === "baserow" ? "Baserow" : null;
  const profileError = research?.profileError;

  return (
    <section aria-labelledby="company-profile-heading" className="flex min-w-0 flex-col rounded-[var(--radius-panel)] border-[6px] border-border bg-surface-raised p-5 shadow-[var(--shadow-card)] sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <h2 id="company-profile-heading" className="text-xl font-bold text-text">Profile</h2>
          <ReadAloudButton
            textToRead={`Company profile. ${text || "No company profile summary is available."}`}
            iconSize={20}
            hoverOnly={false}
          />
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
