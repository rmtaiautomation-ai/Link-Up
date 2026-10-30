import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { baserowConfigFromEnvironment } from "@/lib/baserow/client";
import { runBaserowWorker } from "@/lib/baserow/worker";

export const runtime="nodejs";
export const maxDuration=60;
export const dynamic="force-dynamic";
export async function POST(request:Request) {
  const secret=process.env.BASEROW_CRON_SECRET;
  const expected=secret&&secret.length>=32?Buffer.from(`Bearer ${secret}`):null;
  const received=Buffer.from(request.headers.get("authorization")??"");
  const headers={"Cache-Control":"no-store"};
  if(!expected||expected.length!==received.length||!timingSafeEqual(expected,received))return Response.json({error:"Unauthorized"},{status:401,headers});
  if(process.env.BASEROW_WORKER_ENABLED!=="true")return Response.json({status:"disabled"},{headers});
  try {
    const config=baserowConfigFromEnvironment(process.env.BASEROW_ORG_ID??"");
    return Response.json(await runBaserowWorker(createAdminClient(),config),{headers});
  } catch {
    return Response.json({error:"Company enrichment is unavailable."},{status:503,headers});
  }
}
