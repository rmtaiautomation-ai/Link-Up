import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { baserowConfigFromEnvironment } from "@/lib/baserow/client";
import { runCompanyProfileWorker } from "@/lib/baserow/profile-worker";
export const runtime="nodejs";export const maxDuration=60;export const dynamic="force-dynamic";
export async function POST(request:Request){
  const secret=process.env.BASEROW_CRON_SECRET,expected=secret&&secret.length>=32?Buffer.from(`Bearer ${secret}`):null;
  const received=Buffer.from(request.headers.get("authorization")??""),headers={"Cache-Control":"no-store"};
  if(!expected||expected.length!==received.length||!timingSafeEqual(expected,received))return Response.json({error:"Unauthorized"},{status:401,headers});
  if(process.env.BASEROW_PROFILES_ENABLED!=="true")return Response.json({status:"disabled"},{headers});
  try{return Response.json(await runCompanyProfileWorker(createAdminClient(),baserowConfigFromEnvironment(process.env.BASEROW_ORG_ID??"")),{headers});}
  catch{return Response.json({error:"Company profiles are unavailable."},{status:503,headers});}
}
