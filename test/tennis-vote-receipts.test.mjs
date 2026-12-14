import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {build} from 'esbuild';
const compiled=await build({entryPoints:['src/tennis-vote-receipts.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {tennisIntent,tennisReceiptsEnabled,deliverTennisReceipts,TENNIS_ENDPOINT}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));
const key='a'.repeat(64),env={BGR_TENNIS_VOTE_RECEIPTS:'enabled',BGR_TENNIS_VOTE_SECRET:key};
const token='00000000-0000-4000-8000-000000000001',vote_id='00000000-0000-4000-8000-000000000002',now=Date.parse('2026-12-14T08:00:00Z');
const form=new URLSearchParams({tennis_intent:token});
test('receipt token restricted to enabled exact Tennis listing and one valid UUID',()=>{
 assert.equal(tennisReceiptsEnabled({}),false);
 assert.equal(tennisReceiptsEnabled({...env,BGR_TENNIS_VOTE_SECRET:'fake'}),false);
 assert.equal(tennisIntent(form,'tennis-legacy-rise-to-glory',true),token);
 assert.equal(tennisIntent(form,'other-game',true),null);
 assert.equal(tennisIntent(form,'tennis-legacy-rise-to-glory',false),null);
 const repeated=new URLSearchParams(form);repeated.append('tennis_intent',token);
 assert.equal(tennisIntent(repeated,'tennis-legacy-rise-to-glory',true),null);
});
function fixture(){
 const queries=[];
 const db={prepare(sql){const q={sql,args:[]};queries.push(q);return {bind(...args){q.args=args;return this},async all(){return {results:[{token,vote_id,accepted_epoch:now/1000}]}},async run(){return {meta:{changes:1}}}}}};
 return {db,queries};
}
test('disabled delivery cannot read or transmit anything',async()=>{
 const {db,queries}=fixture();
 assert.equal(await deliverTennisReceipts(db,{},()=>{throw Error('must not send')}),0);
 assert.equal(queries.length,0);
});
test('accepted outbox receipt signed exactly, fixed HTTPS target, anonymous payload',async()=>{
 const {db,queries}=fixture();let sent=0;
 const n=await deliverTennisReceipts(db,env,async(url,init)=>{
  sent++;assert.equal(url,TENNIS_ENDPOINT);assert.equal(init.redirect,'error');
  const ts=init.headers['x-toplist-timestamp'];
  assert.equal(init.headers['x-toplist-signature'],'sha256='+createHmac('sha256',key).update(ts+'.'+init.body).digest('hex'));
  assert.deepEqual(JSON.parse(init.body),{event:'vote',site:'browsergameradar.com',listing:'tennis-legacy-rise-to-glory',incentive:token,vote_id,voted_at:now/1000,test:false});
  return Response.json({status:'verified'});
 },now);
 assert.equal(n,1);assert.equal(sent,1);
 assert.match(queries[0].sql,/FOR UPDATE SKIP LOCKED/);
 assert.equal(queries.filter(q=>q.sql.includes('SET delivered_at')).length,1);
 assert.ok(queries.every(q=>q.sql.includes('bgr_tennis_vote_outbox')));
});
test('failed delivery retains receipt for retry; duplicate acknowledgement completes delivery',async()=>{
 for(const [response,count] of [[new Response(null,{status:503}),0],[Response.json({status:'unavailable'}),0],[Response.json({status:'duplicate'}),1]]){
  const {db,queries}=fixture();
  assert.equal(await deliverTennisReceipts(db,env,async()=>response,now),count);
  assert.equal(queries.filter(q=>q.sql.includes('SET delivered_at')).length,count);
 }
});
