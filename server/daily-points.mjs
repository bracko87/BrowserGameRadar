// Never interpret next_run as the current award day. No replay/backfill.
export async function runDailyPoints({env,published,award,now=Date.now()}){
 if(env.BGR_NEON_CUTOVER!=="approved"||env.BGR_NEON_DAILY_POINTS!=="enabled"||published!==true)return new Response(null,{status:204});
 const date=new Date(now);
 if(!Number.isFinite(date.getTime()))return new Response(null,{status:400});
 // A delayed invocation after UTC midnight must not award a different day.
 // Restrict execution to the scheduled UTC hour, at or after 00:05.
 if(date.getUTCHours()!==0||date.getUTCMinutes()<5)return new Response(null,{status:204});
 try{await award(now);return new Response(null,{status:204});}
 catch(error){console.error("Daily points failed",String(error.code??error.name??"error").replace(/[^a-zA-Z0-9_-]/g,""));return new Response(null,{status:503});}
}
