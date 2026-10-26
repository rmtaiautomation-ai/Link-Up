import { execFileSync } from "node:child_process";
import { readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync } from "node:fs";
import { resolve,sep } from "node:path";
import { parse } from "dotenv";
import { expect,test } from "vitest";
const root=resolve("test-results"),script=resolve("scripts/prepare-daily-lifecycle.mjs");
test("setup reuses a permanent credential and keeps its value out of console output",()=>{
  mkdirSync(root,{recursive:true});const dir=mkdtempSync(root+sep+"daily-setup-");
  try{
    writeFileSync(dir+sep+".env.local","UNCHANGED=value\n");
    const first=execFileSync(process.execPath,[script],{cwd:dir,encoding:"utf8"});
    const env=parse(readFileSync(dir+sep+".env.local")),secret=env.DAILY_LIFECYCLE_CRON_SECRET!;
    expect(secret).toMatch(/^[a-f0-9]{64}$/);expect(env.UNCHANGED).toBe("value");expect(first).not.toContain(secret);
    const second=execFileSync(process.execPath,[script],{cwd:dir,encoding:"utf8"});
    expect(parse(readFileSync(dir+sep+".env.local")).DAILY_LIFECYCLE_CRON_SECRET).toBe(secret);expect(second).not.toContain(secret);
    expect(readFileSync(dir+sep+"test-results/daily-phase8-private/CONFIGURE_DAILY_LIFECYCLE_VAULT.sql","utf8")).toContain(secret);
  }finally{
    if(!resolve(dir).startsWith(root+sep))throw Error("Invalid QA cleanup scope");
    rmSync(dir,{recursive:true,force:true});
  }
});
