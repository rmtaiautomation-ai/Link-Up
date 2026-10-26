import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parse } from "dotenv";

// Prepare the one permanent scheduler credential. Never print its value.
const file=".env.local", source=readFileSync(file,"utf8"), env=parse(source);
let secret=env.DAILY_LIFECYCLE_CRON_SECRET?.trim();
if(secret && (secret.length<32 || /\s/.test(secret))) throw Error("Existing lifecycle secret is invalid; review it before changing credentials.");
if(!secret){
  secret=randomBytes(32).toString("hex");
  const newline=source.includes("\r\n")?"\r\n":"\n";
  writeFileSync(file,source+(source.endsWith("\n")?"":newline)+`DAILY_LIFECYCLE_CRON_SECRET=${secret}${newline}`);
}
const dir="test-results/daily-phase8-private";mkdirSync(dir,{recursive:true});
const sql=`-- PRIVATE: contains the scheduler credential. Never commit or share this file.
-- Run only in this project's Supabase SQL Editor. Does not activate a schedule.
begin;
do $setup$
declare secret_id uuid;
begin
  select id into strict secret_id from vault.secrets where name='daily_lifecycle_cron_secret';
  perform vault.update_secret(secret_id,'${secret}');
exception when no_data_found then
  perform vault.create_secret('${secret}','daily_lifecycle_cron_secret','Robots Helper Daily lifecycle worker');
end;
$setup$;
do $setup$
declare secret_id uuid;
begin
  select id into strict secret_id from vault.secrets where name='daily_lifecycle_worker_url';
  perform vault.update_secret(secret_id,'https://robots-helper-two.vercel.app/api/cron/daily-lifecycle');
exception when no_data_found then
  perform vault.create_secret('https://robots-helper-two.vercel.app/api/cron/daily-lifecycle','daily_lifecycle_worker_url','Robots Helper Daily lifecycle URL');
end;
$setup$;
commit;
-- Share only success/error status, never Vault contents.
`;
writeFileSync(dir+"/CONFIGURE_DAILY_LIFECYCLE_VAULT.sql",sql);
console.log("Prepared DAILY_LIFECYCLE_CRON_SECRET in git-ignored .env.local and private Vault setup in test-results/daily-phase8-private/CONFIGURE_DAILY_LIFECYCLE_VAULT.sql. Existing valid secret reused. Nothing deployed or activated.");
