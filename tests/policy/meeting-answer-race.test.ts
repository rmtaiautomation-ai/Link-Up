import { beforeEach, expect, test, vi } from "vitest";
const state = vi.hoisted(() => ({ signal: {} as Record<string, unknown>, meeting: {} as Record<string, unknown>, changed: false, mutations: [] as Record<string, unknown>[] }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/access", () => ({ getAccessState: async () => ({ kind: "allowed", viewer: {userId:"callee",email:"qa@example.com"}, membership:{orgId:"org",role:"team_member"} }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: (table: string) => {
  let mutation: Record<string, unknown> | undefined;
  const q = { select: () => q, eq: () => q,
    update: (value: Record<string,unknown>) => { mutation=value; state.mutations.push(value); return q; },
    upsert: async () => ({error:null}),
    single: async () => ({data:table==="call_signals"?state.signal:state.meeting,error:null}),
    maybeSingle: async () => ({data:state.changed?null:{id:"qa"},error:null}),
    then: (resolve: (value: unknown)=>unknown) => Promise.resolve({data:mutation?[{id:"qa"}]:[],error:null}).then(resolve) };
  return q;
} }) }));
import { answerCall } from "@/lib/meetings/actions";
const id="123e4567-e89b-42d3-a456-426614174001";
beforeEach(() => {
  state.changed=false; state.mutations=[];
  state.signal={id,meeting_id:id,callee_id:"callee",status:"ringing",created_at:new Date().toISOString(),meetings:{status:"ringing",ended_at:null}};
  state.meeting={room_id:"correct-room",status:"active",ended_at:null,ends_at:new Date(Date.now()+3600000).toISOString()};
});
test("accepted call returns the matching room", async () => expect((await answerCall(id)).data?.roomId).toBe("correct-room"));
test("an end racing the answer cannot return a room", async () => {
  state.meeting.status="ended";state.meeting.ended_at=new Date().toISOString();
  const result=await answerCall(id);expect(result.ok).toBe(false);expect(result.data).toBeUndefined();
});
test("an already changed signal cannot be answered again", async () => {
  state.changed=true;
  const result=await answerCall(id);expect(result.ok).toBe(false);expect(result.data).toBeUndefined();
  expect(state.mutations.some(value=>value.status==="active")).toBe(false);
});
test("ring timeout boundary rejects a late answer", async () => {
  vi.useFakeTimers();
  try { state.signal.created_at=new Date(Date.now()-45000).toISOString();expect((await answerCall(id)).ok).toBe(false); }
  finally {vi.useRealTimers();}
});
