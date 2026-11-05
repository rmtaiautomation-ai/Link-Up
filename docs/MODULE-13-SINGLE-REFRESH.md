# Module 13: one Refresh action

Requested by Rommel following Horace's feedback, November 5, 2026.

The Company research panel has one primary **Refresh** action. It replaces Find
in Baserow, Refresh from Baserow, Refresh Company Profile and the separate status
check. Existing correction controls remain inside their collapsed section.

## Behavior

1. For an existing link, read that exact Baserow company row and its related
   contacts, outreach and research activity.
2. For a missing link, use exact normalized company name plus the explicitly
   supplied company business phone. City, region and company country can narrow
   shared name/phone matches. Missing or conflicting phone/location goes to review;
   a unique name alone is insufficient. Personal attendee details are not used.
   Ambiguous matches, known booking conflicts and substring searches require explicit candidate selection.
   The same Refresh button applies the selection. Replacing an existing link also
   requires the confirmation checkbox in Review company match.
3. Save the import with the existing authorization, source, revision and
   reservation checks. Keep CRM corrections and booking history.
4. Request the company profile using the newly saved revision. The existing
   background worker, cache, safe website reader and scheduler process it.
5. Read saved status every five seconds for up to two minutes while the panel is
   visible. Show completion or a partial-failure message without another button.
   Stop checking when the component unmounts, access or revision changes, or the
   bounded monitoring period ends. A reload shows later completion.

If source import fails, keep saved data. If the import succeeds but the profile
cannot start or finish, identify that partial result instead of claiming full
success. Missing source values remain missing. Baserow stays read-only. There
were no database migrations, permissions or schedule changes for the original
single-button update. The subsequent phone/city correction has a compatible
migration and explicit policy activation; see
[the current implementation notes](MODULE-13-PHONE-CITY-IMPLEMENTATION.md) and
[Phase 7 release evidence](../output/module13/final-review/phase7/).

## Original single-Refresh verification scope

- 306 focused tests across 13 files passed in two disjoint runs. A final rerun
  of the action/UI subset passed 46 tests; it overlaps that total.
- Nine Chromium component checks passed, including keyboard use, automatic
  status updates, candidate confirmation, duplicate clicks, read-only access and
  a 390px viewport.
- Real Baserow GETs with disposable local SQL and the actual component/actions
  passed. That source's website was restricted; its safe partial-profile result
  was tested, not a successful website summary.
- TypeScript, changed-file ESLint and a Webpack production build passed.
- The exact code release `d92f9dd97606fa6d9c4f7f522f6e7817f9491191` reached
  Vercel Production. Sixteen controlled production checks passed, including two
  profile requests completed by the real scheduler, automatic display of their
  results, protection of a city correction and ambiguous-company review.
  Fresh labeled QA clients were archived and the temporary membership and extra
  permission disabled. Compared historical records and source settings were
  unchanged. No vendor booking, email or media session was created.
- An initial incomplete browser-harness run is retained separately and excluded
  from the passing acceptance count. Deployment and controlled production
  evidence are under `output/module13/single-refresh/`.

Historical Module 13 coverage and outstanding limitations retain their original
scope. This interface change does not establish new acceptance of unrelated
modules or change the four protected duplicate CRM records.
