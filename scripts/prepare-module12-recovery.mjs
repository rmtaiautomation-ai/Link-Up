// Generates private, targeted recovery SQL from the ACTUAL deployed snapshot.
// This script connects only to an in-memory PGlite fixture; never hosted SQL.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createCalcomTestDb } from "../tests/policy/calcom-sql-fixture.ts";

export const privateRoot = "output/module12/final-corrections/private/";
export const recoveryFile = privateRoot + "TARGETED_RECOVERY_REVIEW_ONLY.sql";
export const snapshot = JSON.parse(readFileSync(privateRoot + "schema-snapshot.json", "utf8"));
export const snapshotHash = createHash("sha256").update(readFileSync(privateRoot + "schema-snapshot.json")).digest("hex");
export const qi = value => `"${String(value).replaceAll('"', '""')}"`;
export const qs = value => `'${String(value).replaceAll("'", "''")}'`;
export const body = definition => {
  const match = definition.match(/\bAS\s+(\$[\w]*\$)([\s\S]*?)\1/i);
  if (!match) throw new Error("Snapshot function body unavailable");
  return match[2].replaceAll("\r", "");
};
export const changed = [
  ["meeting_has_live_window", "public.meetings"], ["guard_meeting_activity_timestamp", ""],
  ["record_meeting_activity", "uuid"], ["record_guest_meeting_activity", "text"],
  ["guard_one_active_team_meeting", ""], ["guard_one_active_direct_call", ""],
  ["guard_calcom_event_metadata", ""], ["sync_calcom_booking_company", "uuid,text,text,timestamp with time zone"],
  ["apply_calcom_booking_change", "uuid,text,text,text,timestamp with time zone,timestamp with time zone,text,timestamp with time zone,text"],
];
export const triggers = [
  ["meetings", "meetings_guard_activity"], ["meetings", "meetings_one_active_team_guard"],
  ["call_signals", "call_signals_one_active_pair"], ["clients", "clients_guard_calcom_metadata"],
  ["meetings", "meetings_guard_calcom_metadata"],
];
const old = snapshot.functions?.find(f => f.name === "guard_one_active_team_meeting" && f.identityArguments === "");
if (snapshot.formatVersion !== 1 || !old || snapshot.tables?.length !== 3 || old.owner !== "postgres" ||
    old.acl !== "{postgres=X/postgres,service_role=X/postgres}") throw new Error("Snapshot differs from reviewed baseline");
for (const [name] of changed.filter(([name]) => name !== old.name)) {
  if (snapshot.functions.some(f => f.name === name)) throw new Error("Recovery assumes helpers were absent in captured baseline");
}
for (const t of snapshot.tables) {
  if (!["meetings", "clients", "call_signals"].includes(t.name) || t.owner !== "postgres") throw new Error("Unexpected baseline table");
  if (t.columns.some(c => ["calcom_last_event_at", "calcom_last_event_hash", "company_sync_pending", "company_booking_event_at"].includes(c.name)
      || (t.name === "meetings" && c.name === "last_activity_at"))) throw new Error("Candidate columns already present in baseline");
}
const reference = await createCalcomTestDb();
export let expected;
export let expectedTriggers;
try {
  expected = (await reference.query(`select p.proname name, p.prosrc source, p.prosecdef security, p.proconfig config,
      pg_get_function_identity_arguments(p.oid) arguments, pg_get_function_result(p.oid) result
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any($1)`, [changed.map(([n]) => n)])).rows;
  expectedTriggers = (await reference.query(`select c.relname as table_name,t.tgname name,pg_get_triggerdef(t.oid) definition
    from pg_trigger t join pg_class c on c.oid=t.tgrelid where not t.tgisinternal`)).rows;
} finally { await reference.close(); }
if (expected.length !== changed.length) throw new Error("Candidate helper inventory mismatch");

const assertions = [];
const requireSql = (condition, label) => assertions.push(`if not (${condition}) then raise exception ${qs("Recovery stopped: " + label)}; end if;`);
const configSql = config => config == null ? "null::text[]" : `array[${config.map(qs)}]::text[]`;
requireSql("current_user = 'postgres'", "expected database owner session");
for (const t of snapshot.tables) {
  requireSql(`exists(select 1 from pg_class where oid=to_regclass(${qs("public." + t.name)}) and relrowsecurity=${t.rlsEnabled} and relforcerowsecurity=${t.rlsForced} and relacl::text is not distinct from ${t.acl == null ? "null" : qs(t.acl)})`, `${t.name} RLS/ACL drift`);
  for (const c of t.columns) requireSql(`exists(select 1 from pg_attribute where attrelid=to_regclass(${qs("public." + t.name)}) and attname=${qs(c.name)} and not attisdropped and format_type(atttypid,atttypmod)=${qs(c.type)} and attnotnull=${c.notNull})`, `${t.name}.${c.name} drift`);
  for (const g of t.triggers.filter(g => !triggers.some(([table, name]) => t.name === table && g.name === name))) {
    requireSql(`exists(select 1 from pg_trigger where tgrelid=to_regclass(${qs("public." + t.name)}) and tgname=${qs(g.name)} and pg_get_triggerdef(oid)=${qs(g.definition)} and tgenabled=${qs(g.enabled)})`, `${g.name} drift`);
  }
}
for (const f of snapshot.functions.filter(f => f.name !== old.name)) {
  requireSql(`exists(select 1 from pg_proc where oid=to_regprocedure(${qs("public." + f.name + "(" + f.identityArguments + ")")}) and replace(prosrc,chr(13),'')=${qs(body(f.definition))} and prosecdef=${f.securityDefiner} and proconfig is not distinct from ${configSql(f.configuration)} and pg_get_userbyid(proowner)=${qs(f.owner)} and proacl::text is not distinct from ${f.acl == null ? "null" : qs(f.acl)})`, `${f.name} drift`);
}
for (const [name, args] of changed) {
  const signature = `public.${name}(${args})`;
  const e = expected.find(f => f.name === name);
  const sources = [qs(e.source.replaceAll("\r", ""))];
  if (name === old.name) sources.push(qs(body(old.definition)));
  requireSql(`to_regprocedure(${qs(signature)}) is null or exists(select 1 from pg_proc where oid=to_regprocedure(${qs(signature)}) and replace(prosrc,chr(13),'') in (${sources}) and prosecdef=${e.security} and proconfig is not distinct from ${configSql(e.config)} and pg_get_function_result(oid)=${qs(e.result)} and pg_get_userbyid(proowner)='postgres')`, `${name} is not the captured or candidate routine`);
  if (name !== old.name) requireSql(`not exists(select 1 from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid=to_regprocedure(${qs(signature)}) and a.grantee<>0 and pg_get_userbyid(a.grantee) not in ('postgres','anon','authenticated','service_role'))`, `${name} unexpected grantee`);
}
requireSql(`to_regclass('public.calcom_booking_aliases') is null or (
  (select count(*)=3 from pg_attribute where attrelid=to_regclass('public.calcom_booking_aliases') and attnum>0 and not attisdropped)
  and (select count(*)=3 from pg_attribute where attrelid=to_regclass('public.calcom_booking_aliases') and attnotnull and
    ((attname in ('org_id','meeting_id') and atttypid='uuid'::regtype) or (attname='booking_uid' and atttypid='text'::regtype)))
)`, 'UID history table shape drift');
for (const [table, name] of triggers) {
  const accepted = [expectedTriggers.find(t => t.table_name === table && t.name === name)?.definition,
    snapshot.tables.find(t => t.name === table)?.triggers.find(g => g.name === name)?.definition].filter(Boolean);
  if (!accepted.length) throw new Error("Candidate trigger inventory mismatch");
  requireSql(`not exists(select 1 from pg_trigger where tgrelid=to_regclass(${qs("public." + table)}) and tgname=${qs(name)} and pg_get_triggerdef(oid) not in (${accepted.map(qs)}))`, `${name} unexpected definition`);
}

const statements = [
  "-- REVIEW ONLY. Do not execute without coordinated recovery authorization.",
  `-- Captured deployed snapshot SHA256: ${snapshotHash}`,
  `-- Captured at: ${snapshot.capturedAt}; schema snapshot is NOT a data backup.`,
  "-- Restore the previous app in the same controlled window; block new meeting/booking traffic.",
  "-- Preserves added columns, UID history and all rows. Does NOT undo committed booking/company/status changes.",
  "-- Restores prior behavior, including its known lifecycle/company limitations. No CASCADE or data DML.",
  "begin;", "set local lock_timeout='5s';", "set local statement_timeout='30s';",
  `do $recovery_preflight$ begin\n${assertions.join("\n")}\nend $recovery_preflight$;`,
  ...triggers.map(([table, name]) => `drop trigger if exists ${qi(name)} on public.${qi(table)};`),
  old.definition + ";", "alter function public.guard_one_active_team_meeting() owner to postgres;",
  "revoke all on function public.guard_one_active_team_meeting() from public,anon,authenticated,service_role,postgres;",
  "grant execute on function public.guard_one_active_team_meeting() to postgres,service_role;",
];
const oldTrigger = snapshot.tables.find(t => t.name === "meetings").triggers.find(t => t.name === "meetings_one_active_team_guard");
if (oldTrigger?.enabled !== "O") throw new Error("Unexpected baseline team guard state");
statements.push(oldTrigger.definition + ";");
for (const [name, args] of changed.filter(([n]) => n !== old.name)) statements.push(
  `do $disable_helper$ begin if to_regprocedure(${qs(`public.${name}(${args})`)}) is not null then revoke all on function public.${name}(${args}) from public,anon,authenticated,service_role; end if; end $disable_helper$;`);
statements.push(`do $retain_history$ begin if to_regclass('public.calcom_booking_aliases') is not null then
  alter table public.calcom_booking_aliases enable row level security;
  revoke all on public.calcom_booking_aliases from public,anon,authenticated,service_role;
end if; end $retain_history$;`, "commit;");
export const recoverySql = statements.join("\n\n") + "\n";
writeFileSync(recoveryFile, recoverySql);
console.log(JSON.stringify({ generated: true, destination: recoveryFile, snapshotHash, capturedAt: snapshot.capturedAt,
  restoredFunctions: 1, restoredTriggers: 1, disabledNewHelpers: changed.length - 1, hostedConnectionUsed: false }));
