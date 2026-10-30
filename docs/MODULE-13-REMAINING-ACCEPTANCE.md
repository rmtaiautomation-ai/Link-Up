# Module 13 remaining acceptance changes

**October 31 update:** Phase 9 production rollout is complete in its recorded test
scope. See [the completion report](MODULE-13-COMPLETION-REPORT.md). The Preview-only
instructions and earlier pending statements below describe the previous stage.

October 30, 2026 · Asia/Manila. Preview branch only; no production activation.

## Optional booking identifiers

The signed existing webhook reads only distinct company-specific fields:
`companyPhone` / Company phone number and `companyEmail` / Company email address.
Attendee email and attendee phone are never substituted. Blank values clear that
optional company answer; absent fields preserve earlier answers on rescheduling.
Invalid or conflicting optional answers keep the booking and require review.

When `BASEROW_CRM_ENABLED=true` and the explicit organization matches, compatible
service-only booking wrappers call the existing atomic booking functions and
save the optional answers in the same transaction. The private answer table is
not readable by browser roles. Current UID and signed timestamp checks prevent
stale replay from replacing current answers. Intent revision and immutable job
input include the identifiers; changed answers invalidate outstanding leases.

Matching remains normalized company name first, then phone for duplicate names,
then a verified company email where such a source exists. The reviewed Baserow
Email field contains mixed research/contact addresses. It remains excluded from
company-email disambiguation; ambiguous matches require manual selection.
National phone numbers without an explicit country code are not guessed from an
attendee's timezone or address. The existing conservative phone rules apply.

Temporary Cal.com event testing demonstrated support for both optional questions.
Permanent production form edits belong to the eventual rollout, not this Preview
acceptance change. The existing production event remains unchanged.

## Company summary

`source-summary-v2` first uses a useful prepared Baserow summary. Otherwise it
selects complete, supported source sentences about services, customers, service
area and company background from the official source pages. It rejects generic
navigation, privacy/cookie text, questions and testimonial prompts. It bounds the
result to 1,600 characters and retains source URLs/text, hash and retrieval time.
The displayed provenance calls this an **Extractive source summary**.

This is deterministic extractive summarization, not an AI rewrite. It makes no
model request, invents no missing business facts and adds no paid service. When
source material cannot support a useful result, the existing unavailable/retry
path applies. Existing website destination, robots, TLS, size and timeout guards
remain in place. Cache keys include the new generator version so old excerpts
cannot silently satisfy a new summary request.

An actual read-only source/website probe found an accessible existing company and
checked that every summary sentence appears in its retained source text. This
does not by itself prove the new version's deployed SQL publication/cache path;
that acceptance follows the compatible migration and Preview deployment.

## Database and verification order

1. Apply `20261030000300_baserow_booking_identifiers.sql` after the four previously
   applied Module 13 migrations. It adds answer storage and intent columns and
   replaces compatible functions. It does not rewrite historical clients, merge
   duplicates, activate sources, schedule workers or call providers.
2. Run `output/module13/phase8-gaps/VERIFY_BOOKING_IDENTIFIERS.sql`.
3. Verify the hosted schema before publishing compatible Preview code.
4. Use fresh tagged QA accounts/bookings to test answer capture, real source
   import, positive summary publication, provenance, refresh/cache reuse and
   cleanup. Keep fixture duplicate-name evidence separate from live vendor cases.

Existing duplicate CRM records, manual stages, meetings, notifications, notes and
follow-ups remain protected. Existing Daily/email schedules remain unchanged.
No result here grants final Module 13 or Module 12 production approval.
