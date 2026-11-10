import { beforeEach, expect, test, vi } from "vitest";
const state=vi.hoisted(()=>({rpc:vi.fn(),from:vi.fn(),row:null as any,eq:vi.fn()}));
vi.mock("@/lib/supabase/server",()=>({createClient:async()=>({rpc:state.rpc,from:state.from})}));
import { incomingCallStillRinging } from "@/lib/push/incoming";
const id="66666666-6666-4666-8666-666666666666";
beforeEach(()=>{
  state.row={status:"ringing",created_at:new Date(Date.now()-1000).toISOString(),meetings:{status:"ringing",ended_at:null}};
  state.rpc.mockReset().mockResolvedValue({data:true});state.eq.mockReset();
  const q={select:()=>q,eq:(...args:unknown[])=>{state.eq(...args);return q;},maybeSingle:async()=>({data:state.row})};state.from.mockReset().mockReturnValue(q);
});
test("fresh authorized recipient can see the existing answer flow",async()=>{
  expect(await incomingCallStillRinging(id,"recipient")).toBe(true);expect(state.eq).toHaveBeenCalledWith("callee_id","recipient");
});
test("signed-out or revoked session cannot offer a call",async()=>{state.rpc.mockResolvedValue({data:false});expect(await incomingCallStillRinging(id,"recipient")).toBe(false);expect(state.from).not.toHaveBeenCalled();});
test.each(["cancelled","answered","expired","ended","missing"])("%s call is not answerable",async kind=>{
  if(kind==="cancelled"||kind==="answered")state.row.status=kind;
  if(kind==="expired")state.row.created_at=new Date(Date.now()-36_000).toISOString();
  if(kind==="ended")state.row.meetings.ended_at=new Date().toISOString();
  if(kind==="missing")state.row=null;
  expect(await incomingCallStillRinging(id,"recipient")).toBe(false);
});
test("invalid identifiers do not access the database",async()=>{expect(await incomingCallStillRinging("https://attacker.test","recipient")).toBe(false);expect(state.from).not.toHaveBeenCalled();});
