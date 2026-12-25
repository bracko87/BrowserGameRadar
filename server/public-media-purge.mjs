// Process a bounded batch. Duplicate purges are safe; failed rows remain durable.
export async function recoverPublicMediaPurges(pool,purge,{now=new Date(),limit=20}={}){
 const due=await pool.query("SELECT id,cache_tag,attempts FROM public_media_purge_queue WHERE next_attempt_at <= $1 ORDER BY next_attempt_at LIMIT $2",[now.toISOString(),limit]);
 if(!due.rows.length)return {processed:0,failed:0};
 const tags=[...new Set(due.rows.map(row=>row.cache_tag))];
 const ids=due.rows.map(row=>row.id);
 try{
  if(tags.some(tag=>!/^bgr-review-media-[a-f0-9-]{36}$/.test(tag)))throw Error("Invalid media cache tag");
  await purge(tags);
 }catch{
  for(const row of due.rows){
   const delay=Math.min(3600,60*2**Math.min(Number(row.attempts),6));
   await pool.query("UPDATE public_media_purge_queue SET attempts=attempts+1,next_attempt_at=$1 WHERE id=$2 AND attempts=$3",[new Date(now.getTime()+delay*1000).toISOString(),row.id,row.attempts]);
  }
  console.error("BGR_PUBLIC_MEDIA_RECOVERY_FAILED",ids.length);
  return {processed:0,failed:ids.length};
 }
 await pool.query("DELETE FROM public_media_purge_queue WHERE id=ANY($1::text[])",[ids]);
 return {processed:ids.length,failed:0};
}
