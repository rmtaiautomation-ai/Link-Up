> **PROGRESS DRAFT — not the final completion report.** The expanded coverage is
> prepared locally. SQL installation, deployment and hosted acceptance are pending.

**Subject: Module 13 — Staging Lookup Update**

Hi Horace,

I checked the tables inside our staging database and found some Solar prospects
that were not in RHIE_Companies. I’ve prepared the update so the lookup checks the
populated prospect tables one by one and brings the relevant information into the
same CRM record through the single Refresh button. Empty tables are left out.

I’m following your matching rule: company name and business phone, with city as a
supporting check. Scraped phone numbers are still retained and displayed. Where
their type or the company match is uncertain, the record goes to review rather
than being linked automatically. Company email remains optional.

The local tests and read-only Baserow checks have passed. The database installation
and live release checks are the next step, so I’m keeping the final completion
report on hold until those are finished.

Baserow remains read-only, and the four protected duplicate CRM records and their
compared history remain unchanged in the read-only checks.

Thank you,
Rommel
