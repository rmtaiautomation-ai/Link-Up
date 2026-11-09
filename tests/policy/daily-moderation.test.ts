import {afterEach,beforeEach,expect,test,vi} from "vitest";
import {dailyParticipantId} from "@/lib/daily/tokens";

const org="a0000000-0000-4000-8000-000000000001",user="b0000000-0000-4000-8000-000000000001";
const meetingId="c0000000-0000-4000-8000-000000000001",sessionId="e0000000-0000-4000-8000-000000000001";
const state=vi.hoisted(()=>({kind:"allowed",member:true,role:"team_member",team:true,selected:true,
 meeting:null as any,room:null as any,roomReads:0,present:true,self:false,presenceInvalid:false,
 presenceFailure:false,ejectFailure:false,notEjected:false,auditFailure:false,afterPresence:null as null|(()=>void)}));
const {get,request,audit}=vi.hoisted(()=>({get:vi.fn(),request:vi.fn(),audit:vi.fn()}));
vi.mock("@/lib/auth/access",()=>({getAccessState:async()=>({kind:state.kind,viewer:{userId:user,fullName:"QA",email:"qa@example.com"},membership:{orgId:org,role:"administrator",permissions:[]}})}));
vi.mock("@/lib/supabase/server",()=>({createClient:async()=>({rpc:audit,from:(table:string)=>{
 const q={select:()=>q,eq:()=>q,is:()=>q,maybeSingle:async()=>({error:null,data:table==="org_members"?(state.member?{role:state.role}:null):table==="meetings"?state.meeting:table==="team_members"&&state.team?{id:"team"}:null})};return q;
}})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminClient:()=>({rpc:async()=>{state.roomReads++;return{data:{outcome:"found",...state.room},error:null};}})}));
vi.mock("@/lib/daily/selection",()=>({dailyMemberMeetingSelected:async()=>state.selected}));
vi.mock("@/lib/daily/api",async original=>({...await original<typeof import("@/lib/daily/api")>(),DailyApi:class{get=get;},dailyRequest:request}));
import {POST} from "@/app/api/meetings/[meetingId]/participants/remove/route";
const context={params:Promise.resolve({meetingId})};
function input(body:unknown={sessionId},origin="https://app.example.com"){
 return new Request(`https://app.example.com/api/meetings/${meetingId}/participants/remove`,{method:"POST",headers:{origin,"content-type":"application/json"},body:typeof body==="string"?body:JSON.stringify(body)});
}
beforeEach(()=>{
 vi.stubEnv("DAILY_API_KEY","test-private-key");vi.stubEnv("DAILY_DOMAIN","qa.daily.co");vi.stubEnv("DAILY_CONFERENCE_PUBLIC_ORIGIN","");
 Object.assign(state,{kind:"allowed",member:true,role:"team_member",team:true,selected:true,roomReads:0,present:true,self:false,presenceInvalid:false,presenceFailure:false,ejectFailure:false,notEjected:false,auditFailure:false,afterPresence:null});
 state.meeting={id:meetingId,org_id:org,host_id:user,meeting_type:"team_meeting",team_id:org,status:"active",ended_at:null,starts_at:new Date().toISOString(),ends_at:new Date(Date.now()+3600000).toISOString(),created_at:new Date().toISOString(),last_activity_at:null};
 state.room={meeting_id:meetingId,org_id:org,generation:1,room_name:`rh-daily-${meetingId.replaceAll("-","")}-1`,domain:"qa.daily.co",provider_room_id:"d0000000-0000-4000-8000-000000000001",room_url:"https://qa.daily.co/room",expires_at:new Date(Date.now()+3600000).toISOString(),lease_id:null,status:"ready"};
 get.mockReset().mockResolvedValue({privacy:"private"});audit.mockReset().mockImplementation(async()=>({data:null,error:state.auditFailure?{}:null}));request.mockReset().mockImplementation(async(path:string)=>{
  if(path.endsWith("/presence?limit=100")){
   const body=state.presenceInvalid?{}:{data:state.present?[{id:sessionId,userId:state.self?dailyParticipantId(meetingId,{kind:"member",identity:user,displayName:""}):"qa-guest"}]:[]};
   state.afterPresence?.();return Response.json(body,{status:state.presenceFailure?503:200});
  }
  return Response.json({ejectedIds:state.notEjected?[]:[sessionId]},{status:state.ejectFailure?503:200});
 });
});
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();});
const ejects=()=>request.mock.calls.filter(([path])=>path.endsWith("/eject"));

test("authorized host removes exactly one live session without a ban, room mutation or browser privilege grant",async()=>{
 const r=await POST(input(),context);expect(r.status).toBe(200);expect(await r.json()).toEqual({ok:true});expect(r.headers.get("cache-control")).toBe("private, no-store");
 expect(ejects()).toEqual([[`/rooms/${state.room.room_name}/eject`,{method:"POST",body:JSON.stringify({ids:[sessionId],ban:false})}]]);
 expect(state.meeting.status).toBe("active");expect(state.room.status).toBe("ready");expect(audit).toHaveBeenCalledWith("log_audit",expect.objectContaining({p_action:"meeting.participant_removed",p_target_id:meetingId}));
});
test.each(["signed-out","account-disabled","no-membership","pending-invitation"])("%s cannot remove participants",async kind=>{state.kind=kind;expect((await POST(input(),context)).status).toBe(kind==="signed-out"?401:403);expect(get).not.toHaveBeenCalled();});
test("fresh inactive membership overrides cached authorization",async()=>{state.member=false;expect((await POST(input(),context)).status).toBe(403);expect(get).not.toHaveBeenCalled();});
test("nonhost team member cannot remove another participant",async()=>{state.meeting.host_id=org;expect((await POST(input(),context)).status).toBe(403);expect(get).not.toHaveBeenCalled();});
test("a direct-call callee's existing End permission does not confer participant removal",async()=>{state.meeting.host_id=org;state.meeting.meeting_type="call";expect((await POST(input(),context)).status).toBe(403);expect(get).not.toHaveBeenCalled();});
test.each(["primary_admin","administrator","team_leader"])("existing authorized client moderator %s retains moderation scope",async role=>{state.meeting.host_id=org;state.meeting.meeting_type="client";state.role=role;expect((await POST(input(),context)).status).toBe(200);});
test("demoted client administrator cannot reuse cached moderator role",async()=>{state.meeting.host_id=org;state.meeting.meeting_type="client";state.role="team_member";expect((await POST(input(),context)).status).toBe(403);expect(get).not.toHaveBeenCalled();});
test("foreign-organization meeting denied before privileged provider access",async()=>{state.meeting.org_id=user;expect((await POST(input(),context)).status).toBe(404);expect(get).not.toHaveBeenCalled();});
test.each(["ended","cancelled","scheduled","waiting","ringing"])("%s meeting cannot be moderated",async status=>{state.meeting.status=status;expect((await POST(input(),context)).status).toBe(410);expect(get).not.toHaveBeenCalled();});
test("unassigned legacy provider never falls back to Daily moderation",async()=>{state.selected=false;expect((await POST(input(),context)).status).toBe(404);expect(get).not.toHaveBeenCalled();});
test.each([{sessionId,roomName:"other"},{sessionId,ban:true},{sessionId,userId:user},{ids:[sessionId]},{sessionId:"*"},[],"{"])("refuses browser-controlled scope or invalid input %#",async body=>{expect((await POST(input(body),context)).status).toBe(400);expect(get).not.toHaveBeenCalled();});
test("cross-origin requests and oversized bodies fail before provider calls",async()=>{expect((await POST(input({sessionId},"https://foreign.example"),context)).status).toBe(403);expect((await POST(input("x".repeat(1025)),context)).status).toBe(413);expect(get).not.toHaveBeenCalled();});
test("target from another room or an already-left session is refused",async()=>{state.present=false;expect((await POST(input(),context)).status).toBe(404);expect(ejects()).toEqual([]);});
test("host cannot eject their own hashed provider identity",async()=>{state.self=true;expect((await POST(input(),context)).status).toBe(400);expect(ejects()).toEqual([]);});
test("membership suspension racing presence lookup prevents ejection",async()=>{state.afterPresence=()=>{state.member=false;};expect((await POST(input(),context)).status).toBe(403);expect(ejects()).toEqual([]);});
test("meeting End racing presence lookup prevents ejection",async()=>{state.afterPresence=()=>{state.meeting.status="ended";};expect((await POST(input(),context)).status).toBe(410);expect(ejects()).toEqual([]);});
test("changed room generation racing lookup prevents ejection",async()=>{state.afterPresence=()=>{state.room.generation=2;};expect((await POST(input(),context)).status).toBe(409);expect(ejects()).toEqual([]);});
test("retired room is never recreated to remove a participant",async()=>{state.room.status="retired";expect((await POST(input(),context)).status).toBe(409);expect(request).not.toHaveBeenCalled();});
test("missing provider room is not recreated",async()=>{get.mockResolvedValue(null);expect((await POST(input(),context)).status).toBe(409);expect(request).not.toHaveBeenCalled();});
test.each(["presenceFailure","presenceInvalid","ejectFailure"])("provider %s yields a safe error",async key=>{(state as any)[key]=true;const r=await POST(input(),context);expect(r.status).toBe(503);expect(await r.text()).not.toContain("test-private-key");expect(audit).not.toHaveBeenCalled();});
test("provider reply must confirm the exact ejected session",async()=>{state.notEjected=true;expect((await POST(input(),context)).status).toBe(409);expect(audit).not.toHaveBeenCalled();});
test("an audit-write failure does not pretend a confirmed ejection was rolled back",async()=>{state.auditFailure=true;const warn=vi.spyOn(console,"warn").mockImplementation(()=>{});expect((await POST(input(),context)).status).toBe(200);expect(warn).toHaveBeenCalledOnce();expect(ejects()).toHaveLength(1);});
