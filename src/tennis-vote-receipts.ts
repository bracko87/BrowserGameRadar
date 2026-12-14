// Signed receipts are sent only from the accepted-ballot outbox. No IP, email,
// account identifier, or visitor data is sent. No arbitrary callback URL.
export const TENNIS_SLUG='tennis-legacy-rise-to-glory';
export const TENNIS_ENDPOINT='https://cwfznmroiqcyhfkfcrow.supabase.co/functions/v1/tennis-vote-postback?provider=browsergameradar';
export const validIntent=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
export type TennisReceiptEnv={BGR_TENNIS_VOTE_RECEIPTS?:string;BGR_TENNIS_VOTE_SECRET?:string};
export function tennisReceiptsEnabled(env:TennisReceiptEnv){return env.BGR_TENNIS_VOTE_RECEIPTS==='enabled'&&typeof env.BGR_TENNIS_VOTE_SECRET==='string'&&/^[a-f0-9]{64}$/.test(env.BGR_TENNIS_VOTE_SECRET)}
export function tennisIntent(form:URLSearchParams,slug:string,enabled:boolean){
 const values=form.getAll('tennis_intent');
 return enabled&&slug===TENNIS_SLUG&&values.length===1&&validIntent(values[0])?values[0]:null;
}
type Receipt={token:string;vote_id:string;accepted_epoch:number};
export async function deliverTennisReceipts(db:D1Database,env:TennisReceiptEnv,send:typeof fetch=fetch,now=Date.now()){
 if(!tennisReceiptsEnabled(env))return 0;
 // Atomic lease lets overlapping workers avoid sending the same batch. A
 // crash releases the lease after one minute. Tennis also deduplicates.
 const items=(await db.prepare("WITH pending AS (SELECT token FROM bgr_tennis_vote_outbox WHERE delivered_at IS NULL AND accepted_at>clock_timestamp()-interval '30 minutes' AND next_attempt_at<=clock_timestamp() ORDER BY next_attempt_at LIMIT 20 FOR UPDATE SKIP LOCKED) UPDATE bgr_tennis_vote_outbox o SET attempts=o.attempts+1,next_attempt_at=clock_timestamp()+interval '1 minute' FROM pending p WHERE o.token=p.token RETURNING o.token::text,o.vote_id::text,floor(extract(epoch from o.accepted_at))::bigint AS accepted_epoch").all<Receipt>()).results;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.BGR_TENNIS_VOTE_SECRET!),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 let count=0;
 for(const item of items){
  if(!validIntent(item.token)||!validIntent(item.vote_id)||!Number.isSafeInteger(item.accepted_epoch))continue;
  const ts=String(Math.floor(now/1000));
  const body=JSON.stringify({event:'vote',site:'browsergameradar.com',listing:TENNIS_SLUG,incentive:item.token,vote_id:item.vote_id,voted_at:item.accepted_epoch,test:false});
  const signature=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(ts+'.'+body))),b=>b.toString(16).padStart(2,'0')).join('');
  try{
   const r=await send(TENNIS_ENDPOINT,{method:'POST',headers:{'content-type':'application/json','x-toplist-event':'vote','x-toplist-timestamp':ts,'x-toplist-signature':'sha256='+signature},body,redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!r.ok)continue;
   const result=await r.json() as {status?:string};
   if(!['verified','duplicate','duplicate_event','ignored','cooldown'].includes(result.status??''))continue;
   await db.prepare("UPDATE bgr_tennis_vote_outbox SET delivered_at=clock_timestamp() WHERE token=?::uuid AND delivered_at IS NULL").bind(item.token).run();count++;
  }catch{/* Original ballot is already committed; retry next scheduled run. */}
 }
 // Never change ranking tables or historic vote totals. Receipt storage only.
 await db.prepare("DELETE FROM bgr_tennis_vote_outbox WHERE accepted_at<clock_timestamp()-interval '2 days'").run();
 return count;
}
