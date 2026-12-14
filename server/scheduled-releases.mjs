// Only the currently published production deployment may mutate the catalogue.
export async function runScheduledReleases({env,published,release,now=Date.now()}){
 if(env.BGR_NEON_CUTOVER!=="approved"||published!==true)return new Response(null,{status:204});
 if(!Number.isFinite(new Date(now).getTime()))return new Response(null,{status:400});
 try{await release(now);return new Response(null,{status:204});}
 catch(error){console.error("Automatic releases failed",String(error.code??error.name??"error").replace(/[^a-zA-Z0-9_-]/g,""));return new Response(null,{status:503});}
}
