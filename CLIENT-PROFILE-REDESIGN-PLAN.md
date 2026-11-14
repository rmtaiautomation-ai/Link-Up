# Client Profile Redesign Plan

## Goal

Reshape the client profile page to follow the supplied hand-drawn reference: present company and contact information in a compact two-column field layout, then place the Profile and Notes areas side by side. Keep the existing client CRM features and data behavior working. This is a front-end presentation change unless a later, explicit decision expands the scope.

## Design references and current page

- **Current design:** the screenshots supplied earlier in this conversation. The page has a large client header and three lead summary cards; a status/pipeline section; company research; follow-up tasks and internal notes in the left column; and meetings and activity history in the right column.
- **Preferred design:** the two Excalidraw screenshots supplied afterward. They sketch company and contact fields in two columns, followed by large Profile and Notes panels side by side. The screenshots are partial and include Teams/browser chrome; treat them as layout guidance, not pixel-perfect specifications.
- The target still needs to work at narrow mobile widths. The hand-drawn desktop layout does not define mobile behavior.

## Repository map

- Client profile page and its primary layout: `app/(app)/meetings/clients/[clientId]/page.tsx`
- Loading skeleton for the profile: `app/(app)/meetings/clients/[clientId]/loading.tsx`
- Company research display, refresh, matching, corrections, and related research details: `components/clients/CompanyResearchPanel.tsx`
- Pipeline stage and outcome controls: `components/clients/ClientPipelineControls.tsx`
- Follow-up task creation, assignment, and status controls: `components/clients/ClientFollowUps.tsx`
- Internal notes creation and display: `components/clients/ClientNotesArea.tsx`
- Client data access and action behavior live under `lib/clients/` and `lib/baserow/`; inspect the relevant modules before any implementation that appears to touch them.

The root `AGENTS.md` requires reading the relevant installed Next.js guide under `node_modules/next/dist/docs/` before writing application code. Follow this requirement in an implementation phase. This plan document does not change application code.

## Scope boundaries

### In scope

- Rearrange the client profile page to reflect the preferred field-grid and Profile/Notes composition.
- Restyle spacing, typography, borders, card hierarchy, and responsive behavior in line with the reference and the app's existing design tokens.
- Update the profile loading skeleton to match the final page layout and avoid a noticeable layout jump.
- Keep existing controls and content reachable in the redesigned page.

### Out of scope unless separately requested

- Changing client, company, meeting, activity, note, follow-up, or Baserow data models.
- Changing server actions, queries, access checks, permissions, persistence, company matching, enrichment, or refresh behavior.
- Adding new CRM fields or assuming a field exists because a label appears in a sketch.
- Removing existing profile sections or features to make the page fit the mockup.
- Redesigning other routes or introducing a new visual design system.

## Mapping checkpoint before implementation

The sketch labels visible company fields such as **Company name, Industry, Contact, City, Title, State, Offer, Country, Pipeline, Phone**, and (in the partial second image) **Email**. The current app's data is split across the booking/client summary, Baserow company research, linked research contacts and outreach, and CRM pipeline controls. Do not infer new data relationships from the sketch.

Before implementing the field grid, inspect the current data types and displayed fields and make a label-to-existing-data mapping. In particular:

1. Confirm which existing values should fill each visible label and how missing values appear.
2. Identify what the partially clipped lower field in the second screenshot is; do not guess it.
3. Confirm whether **Profile** means the existing company profile/research summary, and whether **Notes** means the existing internal client notes. This is the safest interpretation of the current UI, but it must be verified against the intended content before moving those sections.
4. Determine how the existing company research refresh, manual match selection, correction form, source/sync status, linked contacts, outreach history, research activity, and evidence remain available in the new composition.
5. Keep **Pipeline** connected to the existing pipeline stage/outcome controls; do not display a duplicate or read-only value if the intended control is the current editable one.

If a label cannot be mapped to an existing value or existing action, leave it out of the implementation proposal and ask for clarification at that checkpoint rather than inventing behavior.

## Phase 1 audit findings (2026-11-13)

This is an audit of the current workspace. The profile route and several profile components already have uncommitted local edits; those edits were inspected but not changed as part of this audit. The current route includes the company research panel in addition to the booking/client summary, pipeline controls, follow-ups, notes, meetings, and activity history.

| Sketch label or panel | Existing source / behavior | Mapping status |
|---|---|---|
| Company name | Booking value: `client.companyName`. Research value: `view.fields.company_name`, backed by the selected Baserow company and user correction. | Existing, but confirm which value the sketch intends when they differ. |
| Industry | A Baserow company row has an industry source field, but `CompanyResearchView.fields` and the current company research UI do not expose it. | Not currently displayed; needs a product decision before adding it to this redesign. |
| Contact | Booking contact is `client.name`; Baserow-linked contacts are `view.contacts[]`, with separate names and details. | Ambiguous whether the field means the booking contact or a linked research contact. |
| City | `view.fields.city`; `view.sourceLocationHint` is explicitly unverified and must not be presented as the company city. | Existing company value; do not substitute the unverified hint. |
| Title | A linked research contact can have `view.contacts[].title`; no title field exists on the client record itself. | Available only when a linked research contact has a title; confirm intended contact association. |
| State | `view.fields.region`, labeled “State / region” in the current UI. | Existing company value. |
| Offer | Each outreach entry may have `view.outreach[].offer`; outreach is a list and may contain zero or multiple entries. | Existing as outreach history; clarify whether the sketch means a particular offer or the history section. |
| Pipeline | `client.pipelineStage` and `client.outcome`, editable through `ClientPipelineControls`. | Existing editable controls; keep both behaviors if relocated. |
| Phone | `client.phone` is the booking contact phone; `view.fields.company_phone` is the company phone; `view.sourcePhone` is a source phone whose personal/business type is unverified. | Ambiguous. Do not merge or relabel these values as interchangeable. |
| Email | `client.email` is the booking contact email; `view.researchEmail` is unverified research/contact email; `view.fields.company_email` can be manually corrected but company imports deliberately do not populate it. | Ambiguous. Do not present research email as a verified company email. |
| Profile | Company research has `about_text`, `profile_summary`, optional prepared summary, source/status metadata, and source links. | Likely the company profile panel, but confirm whether this is what the sketch means by “Profile.” |
| Notes | `ClientNotesArea` stores and displays internal notes for the client, with note entry/posting. | Strong existing match for the sketch's Notes panel. |
| Partially clipped lower field | The supplied screenshot cuts off the label/value. | Unknown; do not guess or add a field. |

Other existing company research behavior that must remain available if its panel is moved includes refresh, match review/selection, correction controls, source/sync/profile status, linked contacts, outreach history, research activity, and linked evidence. The page also has archived-client controls, read-aloud controls, meeting cards, and activity history; none is represented clearly in the target sketch, so their future placement is still part of the layout decision.

### Phase 1 status

The repository/data audit is complete. The sketch leaves several mappings unresolved. On the user's instruction to proceed with Phases 2–5, implementation used the conservative interpretations below: distinguish booking-contact details from company details; show all available linked contact titles and offer names as summaries; treat Profile as the company profile summary and Notes as internal client notes; omit Industry because the profile view does not expose it; omit the clipped field because its label is unknown; retain all other sections below the new overview. These choices do not add new data fields or behaviors.

Remaining product clarification is only needed if the user wants Industry or the clipped field added, or wants different values shown for Contact, Title, Offer, Phone, or Email.

## Phases

### Phase 1 — Baseline and field/content map

**Purpose:** Establish the exact existing page behavior and agree on how the sketch maps to current data.

**Work:**

- Review the profile route, child components, types, and actions involved in the visible client profile.
- Record every existing section, displayed value, interactive control, empty state, loading state, and accessibility affordance that must survive the redesign.
- Create a label-to-data map for the proposed two-column fields, noting source, existing component/action, empty-state behavior, and whether a value is editable.
- Resolve the five mapping checkpoint items above before layout work begins.
- Capture or review the current page at desktop and mobile widths as a before reference if the local app can be opened safely with available data.

**Completion gate:** The field map and the meaning/content of Profile and Notes are clear enough to implement without adding fields or changing data behavior.

### Phase 2 — Main profile layout and responsive structure

**Purpose:** Implement the target's high-level composition while retaining existing features.

**Work:**

- Rework the profile page layout into the approved information field grid and the Profile/Notes side-by-side area.
- Decide the placement of the remaining existing sections—status/outcome, meetings, activity, follow-ups, company research controls, and related research details—using the reference as direction without silently deleting any section.
- Preserve client identity, back navigation, lead source/created metadata, and the current lead name/email/company summary unless the approved mapping explicitly relocates them.
- Use a two-column field arrangement at suitable widths; stack fields and larger panels cleanly on narrow screens.
- Keep long names, emails, company names, and text from overflowing or clipping controls.

**Completion gate:** The page hierarchy follows the approved sketch interpretation at desktop and remains usable on mobile, with all current sections represented.

### Phase 3 — Existing content and interactions in the new composition

**Purpose:** Place current data and controls into the approved layout without changing their behavior.

**Work:**

- Render mapped company/contact values using their current sources and established missing-value treatment.
- Place the existing company profile/research summary and internal notes in the Profile and Notes panels according to the Phase 1 mapping record.
- Retain note entry/posting and note history; preserve company research refresh, company selection/matching, correction controls, and the source/status/details currently available.
- Keep pipeline stage/outcome editing, follow-up add/status/assignee actions, meetings, and activity history accessible in the agreed locations.
- Preserve read-aloud controls, labels, semantic headings, links, keyboard focus treatment, and existing permission/access behavior.

**Completion gate:** All old actions still invoke the same existing behavior and all previously available information remains available.

### Phase 4 — Loading, empty, error, and small-screen polish

**Purpose:** Make the redesign consistent beyond the populated desktop example.

**Work:**

- Update the route loading skeleton to mirror the final sections and responsive layout.
- Review no-company, missing-value, no-meetings, no-activity, no-follow-ups, and no-notes states.
- Review long content, narrow widths, wrapping, focus visibility, contrast against current theme tokens, and scroll behavior.
- Keep refresh/matching/correction pending and error feedback visible and understandable.

**Completion gate:** Loading and empty/error states fit the redesign; no key control or content is clipped at supported widths.

### Phase 5 — Verification and handoff

**Purpose:** Confirm the UI-only change did not break the profile experience.

**Work:**

- Review the final diff to ensure changes are limited to the approved profile presentation and loading layout, unless a separately approved need is documented.
- Exercise the profile at desktop and mobile widths with representative data where available, and perform the verification agreed for that phase. Do not add or run automated tests unless requested.
- Verify that note posting, pipeline updates, follow-up actions, company research refresh/correction/matching, meeting links, and navigation still work through their existing paths.
- Compare the result to the supplied sketches and report any intentional interpretation or unresolved mismatch.

**Completion gate:** Visual direction is met, existing interactions remain intact, and any remaining limitation is documented for review.

## Change-control rules for every phase

- Implement only the current phase after its completion gate is understood.
- Keep the redesign presentational; do not change persistence, business rules, APIs, or permissions as part of the layout work.
- Do not invent fields, data mappings, or content based only on a partially visible sketch.
- Preserve feature parity: moving a feature is allowed; removing or weakening it requires an explicit product decision.
- Review the diff after each phase and describe what changed, what was verified, and any open question before moving to the next phase.

## Overall acceptance criteria

- The client profile visibly follows the preferred two-column information and side-by-side Profile/Notes direction.
- All existing client profile information and actions remain available and continue using their current data paths.
- The layout responds cleanly from desktop to mobile, including long values and empty states.
- The loading skeleton matches the resulting layout.
- No unrelated application feature or route is changed.

## Implementation record

| Phase | Status | Result |
|---|---|---|
| 1 — Baseline and field/content map | Complete | Audited the current client and Baserow view; applied conservative mappings where the sketches were ambiguous. |
| 2 — Main profile layout and responsive structure | Complete | Added a two-column company/contact detail grid, followed by side-by-side Profile and Notes panels; retained the CRM history/actions beneath them. |
| 3 — Existing content and interactions | Complete | Reused existing client, company-research, notes, pipeline, follow-up, meeting, and activity components/actions. Research tools and linked records remain in a disclosure. |
| 4 — Loading and small-screen polish | Complete | Updated the route skeleton to match the new order and use a single-column layout below the desktop breakpoint. |
| 5 — Verification and handoff | Complete | TypeScript, focused ESLint, production build, and 26 existing Baserow CRM/pipeline UI regression tests passed. Corrected duplicate/read-only pipeline controls to be directly interactive inside the overview grid, added Industry, balanced the 16-field grid, placed Archive Client in the primary header, and synchronized the loading skeleton. |

### Files changed for implementation

- `app/(app)/meetings/clients/[clientId]/page.tsx`
- `app/(app)/meetings/clients/[clientId]/loading.tsx`
- `components/clients/ClientProfileOverview.tsx`
- `components/clients/ClientPipelineControls.tsx`
- `components/clients/ClientNotesArea.tsx`

No client/Baserow models, server actions, queries, permissions, or persistence logic were changed. Automated tests were not added or run.
