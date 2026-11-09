import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {afterAll,beforeAll,beforeEach,expect,test} from 'vitest';

const org='a0000000-0000-4000-8000-000000000001',otherOrg='a0000000-0000-4000-8000-000000000002';
const member='b0000000-0000-4000-8000-000000000001',outsider='b0000000-0000-4000-8000-000000000002',foreign='b0000000-0000-4000-8000-000000000003';
const direct='c0000000-0000-4000-8000-000000000001',team='c0000000-0000-4000-8000-000000000002';
const original=readFileSync('supabase/migrations/20260907000200_chat_functions.sql','utf8');
const baseline=original.match(/create or replace function public\.is_conversation_participant[\s\S]*?\$\$;/)![0];
const messageHelper=original.match(/create or replace function public\.can_access_message\([\s\S]*?\$\$;/)![0];
const proposed=readFileSync('supabase/migrations/20261107000100_chat_active_membership.sql','utf8');
let db:PGlite;
beforeAll(async()=>{
 db=new PGlite();await db.waitReady;
 await db.exec(`create role authenticated;create role anon;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table org_members(org_id uuid,user_id uuid,status text,removed_at timestamptz);
 create table conversations(id uuid,org_id uuid,kind text,team_id uuid);
 create table conversation_participants(conversation_id uuid,user_id uuid);
 create table team_members(team_id uuid,user_id uuid,removed_at timestamptz);
 create table messages(id uuid,conversation_id uuid,body text,deleted_at timestamptz);
 create function public.is_org_member(p_org_id uuid) returns boolean language sql stable security definer as $$select exists(select 1 from org_members where org_id=p_org_id and user_id=auth.uid() and status='active' and removed_at is null)$$;
 insert into org_members values('${org}','${member}','active',null),('${org}','${outsider}','active',null),('${otherOrg}','${foreign}','active',null);
 insert into conversations values('${direct}','${org}','direct',null),('${team}','${org}','team','${team}');
 insert into conversation_participants values('${direct}','${member}'),('${direct}','${foreign}');
 insert into team_members values('${team}','${member}',null);
 insert into messages values('${direct}','${direct}','direct QA',null),('${team}','${team}','team QA',null);`);
 await db.exec(baseline);await db.exec(messageHelper);
 await db.exec(`alter table messages enable row level security;create policy read_messages on messages for select to authenticated using(public.is_conversation_participant(conversation_id));grant select on messages to authenticated;grant usage on schema auth to authenticated;grant execute on function public.can_access_message(uuid) to authenticated;`);
});
beforeEach(async()=>{await db.exec(proposed);await db.exec("update org_members set status='active',removed_at=null;update team_members set removed_at=null;");});
afterAll(async()=>{await db?.close();});
async function asUser(user:string,sql:string){await db.exec('begin;set local role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[user]);try{return(await db.query(sql)).rows;}finally{await db.exec('rollback');}}
const read=(user:string,conversation=direct)=>asUser(user,`select body from messages where conversation_id='${conversation}'`);

test('reproduces the original suspended direct-chat read, then the proposed helper denies the identical identity',async()=>{await db.exec(baseline);await db.exec(`update org_members set status='suspended' where user_id='${member}'`);expect(await read(member)).toHaveLength(1);await db.exec(proposed);expect(await read(member)).toEqual([]);});
test('active direct participant retains message access',async()=>{expect(await read(member)).toEqual([{body:'direct QA'}]);});
test('active same-org nonparticipant remains denied',async()=>{expect(await read(outsider)).toEqual([]);});
test('an invalid explicit participant row cannot grant cross-org access',async()=>{expect(await read(foreign)).toEqual([]);});
test('removed organization membership loses direct access without changing the caller identity',async()=>{await db.exec(`update org_members set removed_at=now() where user_id='${member}'`);expect(await read(member)).toEqual([]);});
test('suspension denies downstream message-helper access used by attachment metadata policies',async()=>{await db.exec(`update org_members set status='suspended' where user_id='${member}'`);expect(await asUser(member,`select public.can_access_message('${direct}') as allowed`)).toEqual([{allowed:false}]);});
test('active live team membership retains access',async()=>{expect(await read(member,team)).toEqual([{body:'team QA'}]);});
test('removing team membership immediately denies that team conversation',async()=>{await db.exec('update team_members set removed_at=now()');expect(await read(member,team)).toEqual([]);});
test('suspension denies team access too',async()=>{await db.exec(`update org_members set status='suspended' where user_id='${member}'`);expect(await read(member,team)).toEqual([]);});
test('restoring active membership restores the original direct participation without new grants',async()=>{await db.exec(`update org_members set status='suspended' where user_id='${member}'`);expect(await read(member)).toEqual([]);await db.exec(`update org_members set status='active' where user_id='${member}'`);expect(await read(member)).toHaveLength(1);});
