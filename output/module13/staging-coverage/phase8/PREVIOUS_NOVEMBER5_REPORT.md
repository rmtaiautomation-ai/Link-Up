> **DRAFT ON HOLD — November 6, 2026:** Expanded staging lookup is deployed and activated. The claim-isolation correction passed its fresh scheduled Production check. Controlled expanded acceptance and cleanup are still in progress. See [current staging coverage status](../staging-coverage/STATUS.md). The earlier email below describes the November 5 deployment; it will be replaced after final acceptance and cleanup.

**Subject: Module 13 — Final Review Updates and Verification**

Hi Horace,

I’ve completed the updates from your review and verified them on the live app on November 5.

**1. Baserow source — staging is intentional during testing**

As we discussed, Robots Helper remains connected to Workspace 158, Database 263, named **staging**, using the RHIE_Companies table (847). This is intentional while we are still testing. I have not switched databases. Any move to the authoritative live prospect database will require your approval.

Baserow remains read-only. The integration does not create or change Baserow records.

**2. Matching — company name and business phone, with city as support**

The updated rule is deployed. New automatic matches require the company name and a matching **company business phone**, with city helping distinguish similar or duplicate companies. Personal contact phone numbers are not used as a substitute. Missing, conflicting or uncertain details go to manual review while the booking still succeeds.

The booking form now includes an optional Company city question and a clearer Company business phone number label. Company phone and email remain optional booking answers; email is not required for verification. Refreshing an existing link keeps its saved company unless an authorized user explicitly confirms a replacement.

The Company Email booking answer is stored separately from the attendee/contact email. Its private storage is `crm_baserow_booking_answers.details.companyEmail`, with a matching-work copy in `crm_baserow_booking_intents.company_email`. It does not overwrite the contact’s email or populate a verified company-email profile field.

The mixed Baserow Email field remains excluded from company verification. A separate verified Company Email source field has not been created or mapped. Once your Baserow administrator provides and verifies it, we can review its mapping as optional supporting information. It would not replace the name/phone checks or override a conflict.

**3. Company profiles — sourced information, with missing details kept clear**

Profiles use available Baserow research or permitted company website/About Us information, with source links and retrieval dates. Missing information is not invented. I verified a successful sourced profile and an unavailable-website case; the latter stayed clearly marked unavailable and retained saved information and corrections.

**4. Final verification — deployed and operational in the tested scope**

The existing minute schedule is active, both workers returned successful responses, and actual scheduled processing matched the controlled booking to the correct company. The single **Refresh** button worked for authorized users, while a read-only user had no refresh controls. Manual corrections, including an intentionally blank field, survived refresh.

The live test also confirmed that rescheduling and cancellation preserved the client, appointment history, company research and corrections. I cancelled the test booking, removed its temporary event and disabled temporary access, retaining the labeled test history.

All four previously identified duplicate CRM records and their compared history remain unchanged. No consolidation, deletion, archive or reassignment of those four records was performed. Ivan’s saved pipeline stage is unchanged.

Shared-phone/city edge cases have automated coverage; a suitable live example was not available. The real booking used a hidden labeled test event, and the public booking-form changes were checked separately. This correction does not claim a new complete audio or inbox-delivery audit. Existing schedules, credentials and billing settings were preserved.

Application: https://robots-helper-two.vercel.app

The updates are deployed and ready for your final review. Please confirm your Module 13 approval or any further changes you would like.

Thank you,
Rommel
