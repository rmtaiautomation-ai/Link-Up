import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { createCalcomTestDb } from "./calcom-sql-fixture";
import type { BaserowWorkerDb } from "@/lib/baserow/worker";

/** Actual SQL, ephemeral local database. No hosted database writes. */
export async function createBaserowWorkerTestDb() {
  const db=await createCalcomTestDb();
  await db.exec(`alter table clients add column is_archived boolean not null default false,add column phone text;
    create table profiles(id uuid primary key);
    create function can_manage_client_pipeline(uuid) returns boolean language sql as $$select false$$;`);
  const core=readFileSync("supabase/migrations/20260825000100_enums_and_core_tables.sql","utf8");
  await db.exec(core.match(/create table public.audit_log \([\s\S]*?\n\);/)![0]);
  for(const file of ["20261029000200_baserow_crm_foundation.sql","20261029000300_baserow_booking_worker.sql"])
    await db.exec(readFileSync(`supabase/migrations/${file}`,"utf8"));
  return db;
}
export function baserowWorkerSqlTransport(db:PGlite):BaserowWorkerDb {
  return {async rpc(name,args){
    try {
      if(!/^[a-z_]+$/.test(name)||Object.keys(args).some(k=>!/^[a-z_]+$/.test(k)))throw new Error("Invalid fixture identifier");
      const result=await db.query<{result:unknown}>(`select ${name}(${Object.keys(args).map((k,i)=>`${k}=>$${i+1}`).join(",")}) result`,
        Object.values(args).map(value=>value!==null&&typeof value==='object'?JSON.stringify(value):value));
      return {data:result.rows[0]?.result,error:null};
    }catch(error){return {data:null,error};}
  }};
}
