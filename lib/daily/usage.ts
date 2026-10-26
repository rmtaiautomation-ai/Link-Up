import { z } from "zod";

const participantSchema=z.object({participant_id:z.string().min(1),join_time:z.number().int().nonnegative(),duration:z.number().nonnegative().nullable().optional()});
const sessionSchema=z.object({id:z.string().min(1),room:z.string(),start_time:z.number().int().nonnegative(),
  ongoing:z.boolean(),participants:z.array(participantSchema).optional()});
const pageSchema=z.object({total_count:z.number().int().nonnegative().optional(),data:z.array(sessionSchema)});
type Session=z.infer<typeof sessionSchema>;
const appRoom=/^rh-daily-[a-f0-9]{32}-[1-9][0-9]?$/;

/** Call analytics estimate only. No invoice, allowance, product category or cost inference. */
export function summarizeDailySessions(input:unknown[],from:number,to:number) {
  const sessions=new Map<string,Session>();
  for(const raw of input){const s=sessionSchema.parse(raw);if(s.start_time>=from&&s.start_time<to)sessions.set(s.id,s);}
  let completed=0,ongoing=0,missing=0,connections=0,seconds=0,appSeconds=0;
  for(const s of sessions.values()){
    if(s.ongoing){ongoing++;continue;}
    completed++;
    if(!s.participants?.length){missing++;continue;}
    const records=new Map<string,z.infer<typeof participantSchema>>();
    for(const p of s.participants){
      const key=`${p.participant_id}:${p.join_time}`,previous=records.get(key);
      if(!previous || (p.duration??-1)>(previous.duration??-1))records.set(key,p);
    }
    for(const p of records.values()){
      if(p.duration==null){missing++;continue;}
      const elapsed=Math.max(0,Math.min(to,p.join_time+p.duration)-Math.max(from,p.join_time));
      connections++;seconds+=elapsed;if(appRoom.test(s.room))appSeconds+=elapsed;
    }
  }
  const minutes=(s:number)=>Math.round(s/60*1000)/1000;
  return {sessions:sessions.size,completedSessions:completed,ongoingSessionsExcluded:ongoing,
    missingParticipantRecords:missing,participantConnections:connections,
    estimatedCompletedParticipantMinutes:minutes(seconds),estimatedAppParticipantMinutes:minutes(appSeconds),
    estimatedOtherRoomParticipantMinutes:minutes(seconds-appSeconds)};
}

export async function collectDailyUsage(options:{apiKey:string;from:Date;to:Date;transport?:typeof fetch;maxPages?:number}) {
  const from=Math.floor(options.from.getTime()/1000),to=Math.floor(options.to.getTime()/1000),maxPages=options.maxPages??20;
  if(!options.apiKey || /\s/.test(options.apiKey) || !Number.isFinite(from)||!Number.isFinite(to)||from>=to
    || !Number.isInteger(maxPages)||maxPages<1||maxPages>20)throw Error("Invalid usage report configuration.");
  const transport=options.transport??fetch,rows:Session[]=[],cursors=new Set<string>();
  let cursor:string|undefined,complete=false,pages=0;
  for(let page=0;page<maxPages;page++){
    const url=new URL("https://api.daily.co/v1/meetings");
    url.searchParams.set("timeframe_start",String(from));url.searchParams.set("timeframe_end",String(to));
    url.searchParams.set("limit","100");if(cursor)url.searchParams.set("starting_after",cursor);
    const response=await transport(url,{headers:{Authorization:`Bearer ${options.apiKey}`},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error(`Daily usage request failed (HTTP ${response.status}).`);
    const result=pageSchema.safeParse(await response.json());if(!result.success)throw Error("Daily usage response format is unavailable.");
    const data=result.data;pages++;rows.push(...data.data);
    if(data.data.length<100){complete=true;break;}
    cursor=data.data.at(-1)!.id;if(cursors.has(cursor))break;cursors.add(cursor);
  }
  const totals=summarizeDailySessions(rows,from,to);
  return {generatedAt:new Date().toISOString(),source:"Daily GET /v1/meetings (read-only)",
    from:options.from.toISOString(),toExclusive:options.to.toISOString(),pages,complete,
    scope:"Sessions starting in the selected UTC interval; completed participant durations clipped to the interval. Sessions starting earlier and ongoing/unreported time are excluded.",
    ...totals,billing:{verified:false,chargedAmount:null,remainingIncludedMinutes:null,audioOnlyClassification:null,
      note:"Analytics are approximate and can arrive late. Confirm actual cycle, allowance, category, add-ons and charges in Daily Billing; this report does not establish them."},
    needsReview:!complete||totals.ongoingSessionsExcluded>0||totals.missingParticipantRecords>0};
}
