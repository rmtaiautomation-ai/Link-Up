import { expect,test,vi } from "vitest";
import { collectDailyUsage,summarizeDailySessions } from "@/lib/daily/usage";
const room=`rh-daily-${"a".repeat(32)}-1`,from=1000,to=10000;
const session=(id="session-1",overrides={})=>({id,room,start_time:1000,ongoing:false,
  participants:[{participant_id:"p1",join_time:1000,duration:1800,user_name:"private display name"},
    {participant_id:"p2",join_time:1000,duration:1800}],...overrides});
test("two participants at thirty minutes estimate sixty minutes without retaining identity",()=>{
  const result=summarizeDailySessions([session()],from,to);
  expect(result.estimatedCompletedParticipantMinutes).toBe(60);expect(result.estimatedAppParticipantMinutes).toBe(60);
  expect(JSON.stringify(result)).not.toContain("private display name");expect(JSON.stringify(result)).not.toContain(room);
});
test("duplicate pages and connection records do not double count; deliberate rejoin contributes its own duration",()=>{
  const s=session("one",{participants:[{participant_id:"p",join_time:1000,duration:60},{participant_id:"p",join_time:1000,duration:60},{participant_id:"p",join_time:2000,duration:120}]});
  expect(summarizeDailySessions([s,s],from,to)).toMatchObject({sessions:1,participantConnections:2,estimatedCompletedParticipantMinutes:3});
});
test("ongoing, missing and out-of-interval sessions never become a fabricated billing total",()=>{
  expect(summarizeDailySessions([session("one",{ongoing:true}),session("two",{participants:[]}),session("three",{start_time:10000})],from,to))
    .toMatchObject({sessions:2,ongoingSessionsExcluded:1,missingParticipantRecords:1,estimatedCompletedParticipantMinutes:0});
});
test("clip participant overlap to requested interval and separate other room usage",()=>{
  expect(summarizeDailySessions([session("one",{room:"manual-room",participants:[{participant_id:"p",join_time:9990,duration:120}]})],from,to))
    .toMatchObject({estimatedCompletedParticipantMinutes:0.167,estimatedAppParticipantMinutes:0,estimatedOtherRoomParticipantMinutes:0.167});
});
test("pagination uses only the fixed Daily host and ID cursor, strips private fields and bounds work",async()=>{
  const transport=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({data:Array.from({length:100},(_,i)=>session(`id-${i}`))}))
    .mockResolvedValueOnce(Response.json({data:[session("extra")]}));
  const result=await collectDailyUsage({apiKey:"test-key",from:new Date(from*1000),to:new Date(to*1000),transport});
  expect(result).toMatchObject({complete:true,pages:2,sessions:101,billing:{verified:false,chargedAmount:null,audioOnlyClassification:null}});
  const url=new URL(String(transport.mock.calls[1]![0]));expect(url.origin).toBe("https://api.daily.co");expect(url.searchParams.get("starting_after")).toBe("id-99");
  expect(JSON.stringify(result)).not.toContain("test-key");expect(JSON.stringify(result)).not.toContain("private display name");
});
test("page cap and repeated cursor mark estimates incomplete",async()=>{
  const transport=vi.fn<typeof fetch>().mockImplementation(async()=>Response.json({data:Array.from({length:100},(_,i)=>session(`id-${i}`))}));
  const capped=await collectDailyUsage({apiKey:"test-key",from:new Date(from*1000),to:new Date(to*1000),maxPages:1,transport});
  expect(capped).toMatchObject({complete:false,needsReview:true});
  const repeated=await collectDailyUsage({apiKey:"test-key",from:new Date(from*1000),to:new Date(to*1000),transport});
  expect(repeated).toMatchObject({complete:false,pages:2,sessions:100});
});
test.each([401,429,500])("HTTP %s never exposes provider errors",async status=>{
  await expect(collectDailyUsage({apiKey:"test-key",from:new Date(from*1000),to:new Date(to*1000),transport:async()=>Response.json({private:"secret"},{status})}))
    .rejects.toThrow(`HTTP ${status}`);
});
test("invalid responses and intervals fail instead of reporting zero usage",async()=>{
  await expect(collectDailyUsage({apiKey:"test-key",from:new Date(0),to:new Date(1),transport:async()=>Response.json({})})).rejects.toThrow("configuration");
  await expect(collectDailyUsage({apiKey:"test-key",from:new Date(from*1000),to:new Date(to*1000),transport:async()=>Response.json({data:[{}]})})).rejects.toThrow("format");
});
