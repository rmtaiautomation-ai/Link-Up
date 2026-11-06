**Subject: Module 13 — Expanded Staging Lookup and Final Verification**

Hi Horace,

I’ve completed the staging lookup update and verified the working flow on the live app on November 6.

**1. Source — the same staging database, with broader table coverage**

Robots Helper remains connected to Workspace 158, Database 263, named **staging**, as agreed during testing. I reviewed the 22 accessible tables. The lookup now checks the populated Solar Leads Master and RHIE_Companies tables, rather than relying only on RHIE_Companies. Available contacts, outreach, activities, services, opportunities and replies are brought in through their reviewed links.

Empty Video Production Queue and blank Roofing/HVAC placeholders are excluded. Future populated sources will need their fields reviewed before inclusion. No database switch or bulk historical import was performed, and Baserow remains read-only.

**2. Matching — your company name, business phone and city rule is preserved**

Automatic linking still requires company name and a matching company business phone, with city supporting the decision. Uncertain or conflicting details go to manual review. Scraped phone numbers are retained and displayed as source phone numbers when their personal/business type is unknown; they are not silently treated as verified company numbers.

Company email remains optional and separate from the attendee’s contact email. The mixed Baserow Email field is excluded from company verification. No separate verified Company Email source field was created or mapped in this update.

**3. Refresh and profiles — one button, with saved corrections protected**

The single **Refresh** button finds the available source record, allows explicit selection when needed, imports its details and updates the company profile. Later refreshes keep the exact saved table and record. Changing the linked company requires confirmation.

Profiles use available research and permitted public website/About Us information, with source links and retrieval dates. Missing details are not invented. Manual corrections and intentionally blank fields remain protected during refresh.

**4. Final verification — completed in the controlled live test**

A real labeled Cal.com booking reached the CRM through its signed delivery. The minute scheduler found the company in Solar Leads Master outside RHIE_Companies and correctly sent it for review because its phone type was unverified. After explicit selection, its details and sourced profile appeared in the CRM. A second Refresh preserved the saved corrections and blank phone field.

Authorized users could refresh; a read-only user could view the research but could not refresh through either the page or a direct server request. Rescheduling and cancellation preserved the client, appointment history, company link and corrections. The test booking was cancelled, its Daily room generations were confirmed absent, the temporary event/webhook were removed and temporary access was disabled. Labeled test history was retained.

During final checks I found and corrected a job-handling regression in the database update that could interrupt profile refreshes. The correction passed 29 SQL checks, and a fresh scheduled Production refresh passed afterward. Earlier failed checks remain recorded separately.

All four previously identified duplicate CRM records and their compared history remain unchanged. No merge, deletion, archive or reassignment of those four records was performed. Existing Daily/email schedules, Google credentials and billing settings were not changed.

Duplicate-name, same-row-number and concurrency edge cases retain automated SQL/component coverage; not every edge case was forced against live vendors. This update does not claim a new full audio or inbox-delivery audit.

Application: https://robots-helper-two.vercel.app

The update is deployed and ready for your final review. Please confirm your Module 13 approval or any further changes you would like.

Thank you,
Rommel
