import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

/** Real candidate SQL and existing email/notification triggers in a local engine. */
export async function createCalcomTestDb(options: { applyConflictFix?: boolean } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create type notification_kind as enum ('client_booking','message','team_message','meeting_soon');
    create table organizations(id uuid primary key,slug text);
    create table org_members(org_id uuid,user_id uuid,role text,status text,removed_at timestamptz);
    create table teams(id uuid,org_id uuid,archived_at timestamptz);
    create table team_members(team_id uuid,user_id uuid,removed_at timestamptz);
    create table clients(id uuid primary key default gen_random_uuid(),org_id uuid,name text,email text,company_name text,last_activity_at timestamptz,
      pipeline_stage text default 'proposal',outcome text default 'interested');
    create table meetings(id uuid primary key default gen_random_uuid(),org_id uuid references organizations(id),
      client_id uuid references clients(id),booking_uid text unique,meeting_type text,status text,title text,starts_at timestamptz,
      ends_at timestamptz,started_at timestamptz,ended_at timestamptz,cancelled_at timestamptz,duration_seconds integer,
      timezone text,notes text,room_id text,team_id uuid,host_id uuid,created_at timestamptz default now());
    create table call_signals(id uuid primary key default gen_random_uuid(),meeting_id uuid,caller_id uuid,callee_id uuid,status text,responded_at timestamptz);
    create table booking_type_mappings(org_id uuid,booking_type text,team_id uuid);
    create table notification_preferences(user_id uuid,messages boolean default true,meeting_reminders boolean default true,client_bookings boolean default true);
    create table notifications(id uuid primary key default gen_random_uuid(),org_id uuid,user_id uuid,kind notification_kind,
      title text,body text,actor_id uuid,related_type text,related_id uuid,event_id text,metadata jsonb);
    create unique index notifications_user_event_unique on notifications(user_id,event_id) where event_id is not null;
    create function is_org_member(p_org uuid) returns boolean language sql stable security definer as $$
      select exists(select 1 from org_members where org_id=p_org and user_id=auth.uid() and status='active' and removed_at is null)$$;
    create function current_org_role(p_org uuid) returns text language sql stable security definer as $$
      select role from org_members where org_id=p_org and user_id=auth.uid() and status='active' and removed_at is null limit 1$$;
    grant usage on schema auth to authenticated;
    grant select,insert,update on meetings,clients to authenticated;
  `);
  const notification = readFileSync("supabase/migrations/20260909000200_notifications_functions_and_triggers.sql","utf8");
  await db.exec(notification.match(/create or replace function public.create_notification\([\s\S]*?\$\$;/)![0]);
  const hardening=readFileSync("supabase/migrations/20261012000100_module12_security_hardening.sql","utf8");
  await db.exec(hardening.slice(hardening.indexOf("create or replace function public.guard_meeting_identity()"),hardening.indexOf("-- These are implementation helpers")));
  for (const file of ["20261015000100_booking_alerts_and_email_jobs.sql","20261019000100_meeting_activity_lifecycle.sql","20261019000200_calcom_company_sync.sql","20261020000100_calcom_atomic_booking_create.sql"]) {
    await db.exec(readFileSync(`supabase/migrations/${file}`,"utf8"));
  }
  if (options.applyConflictFix !== false) {
    await db.exec(readFileSync("supabase/migrations/20261029000100_calcom_nonretryable_conflicts.sql", "utf8"));
  }
  return db;
}

/** Replace PostgREST transport only; all booking/transaction logic stays in SQL. */
export function calcomSqlTransport(db: PGlite, beforeRpc?: (name: string) => { code: string } | null) {
  const allowed=new Set(["organizations","meetings","clients","booking_type_mappings","org_members","team_members","notifications","calcom_booking_aliases","daily_meeting_rooms"]);
  function identifier(value:string) { if(!/^[a-z_]+$/.test(value)) throw new Error("Unsupported QA identifier"); return `"${value}"`; }
  return {
    async rpc(name:string,args:Record<string,unknown>) {
      const injected=beforeRpc?.(name);if(injected) return {data:null,error:injected};
      try {
        const params=Object.keys(args).map((key,i)=>`${identifier(key)}=>$${i+1}`).join(",");
        const result=await db.query<{result:unknown}>(`select ${identifier(name)}(${params}) result`,Object.values(args));
        return {data:result.rows[0]?.result,error:null};
      } catch(error) {return {data:null,error:error as {code:string}};}
    },
    from(table:string) {
      if(!allowed.has(table)) throw new Error("Unsupported QA table");
      const conditions:string[]=[];const args:unknown[]=[];let columns="*";let cap="";let mutation:Record<string,unknown>|Array<Record<string,unknown>>|undefined;let insert=false;
      function filter(key:string,op:string,value:unknown) {args.push(value);conditions.push(`${identifier(key)} ${op} $${args.length}`);return q;}
      async function execute() {
        try {
          let sql:string; const values=[...args];
          const where=conditions.length?` where ${conditions.join(" and ")}`:"";
          if(mutation) {
            const records=Array.isArray(mutation)?mutation:[mutation];
            const fields=[...new Set(records.flatMap(record=>Object.keys(record).filter(key=>record[key]!==undefined)))];
            const groups=records.map(record=>fields.map(key=>{values.push(record[key]??null);return `$${values.length}`;}));
            sql=insert?`insert into ${identifier(table)}(${fields.map(identifier).join(",")}) values${groups.map(group=>`(${group.join(",")})`).join(",")} returning ${columns}`:
              `update ${identifier(table)} set ${fields.map((key,i)=>`${identifier(key)}=${groups[0]![i]}`).join(",")}${where} returning ${columns}`;
          } else sql=`select ${columns} from ${identifier(table)}${where}${cap}`;
          return {data:(await db.query(sql,values)).rows,error:null};
        } catch(error) {return {data:null,error:error as {code:string}};}
      }
      const q={
        select(value:string){columns=value.split(",").map(v=>v.trim()==="*"?"*":identifier(v.trim())).join(",");return q;},
        eq:(key:string,value:unknown)=>filter(key,"=",value),ilike:(key:string,value:unknown)=>filter(key,"ilike",value),
        is(key:string,value:unknown){if(value!==null)throw new Error("QA null filter only");conditions.push(`${identifier(key)} is null`);return q;},
        in(key:string,values:unknown[]){args.push(values);conditions.push(`${identifier(key)}=any($${args.length}::text[])`);return q;},
        not:(key:string,_op:string,value:unknown)=>filter(key,"not like",value),
        limit(value:number){cap=` limit ${Number(value)}`;return q;},
        update(value:Record<string,unknown>){mutation=value;return q;},insert(value:Record<string,unknown>|Array<Record<string,unknown>>){mutation=value;insert=true;return q;},
        async maybeSingle(){const r=await execute();return {data:r.data?.[0]??null,error:r.error};},
        async single(){return q.maybeSingle();},
        then:(resolve:(value:unknown)=>unknown)=>execute().then(resolve),
      };return q;
    },
  };
}
