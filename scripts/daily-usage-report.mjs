import { readFileSync,writeFileSync,mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { parse } from "dotenv";
import { collectDailyUsage } from "../lib/daily/usage.ts";

const args=process.argv.slice(2),settings={};
for(let i=0;i<args.length;i+=2){
  if(!["--from","--to","--out"].includes(args[i]) || !args[i+1])throw Error("Usage: node --use-system-ca scripts/daily-usage-report.mjs [--from ISO] [--to ISO] [--out path.json]");
  settings[args[i]]=args[i+1];
}
const now=new Date(),from=new Date(settings["--from"]??Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)),to=new Date(settings["--to"]??now);
const output=settings["--out"]??"output/daily-migration/phase8/usage-estimate.json";
try{
  const env=parse(readFileSync(".env.local"));
  const report=await collectDailyUsage({apiKey:env.DAILY_API_KEY??"",from,to});
  mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2));
  console.log(JSON.stringify({output,...report}));
  if(!report.complete)process.exitCode=2;
}catch{
  console.error("Daily usage report failed. Check the key, date interval, network and provider availability. No provider response or credentials printed.");process.exitCode=1;
}
