import test from "node:test";
import assert from "node:assert/strict";
import { sendControlCenterTelemetry } from "../src/control-center-transport.ts";
const config={endpoint:"https://ucfnpprswwdsirvwoqzk.supabase.co/functions/v1/ingest-game-telemetry",token:"x".repeat(40)};
test("authorized telemetry sends only to fixed endpoint",async()=>{
  let called=0;
  assert.equal(await sendControlCenterTelemetry(config,[],async(url,options)=>{
    called++;
    assert.equal(url,config.endpoint);
    assert.equal(options.redirect,"error");
    assert.equal(JSON.parse(options.body).sourceProjectRef,"browser-game-radar");
    return new Response(null,{status:204});
  }),true);
  assert.equal(called,1);
});
test("rejects foreign destination and short token without sending",async()=>{
  let called=0;
  const fetcher=async()=>{called++;return new Response(null,{status:204});};
  assert.equal(await sendControlCenterTelemetry({...config,endpoint:"https://example.com"},[],fetcher),false);
  assert.equal(await sendControlCenterTelemetry({...config,token:"short"},[],fetcher),false);
  assert.equal(called,0);
});
test("transport failure is isolated",async()=>{
  assert.equal(await sendControlCenterTelemetry(config,[],async()=>{throw Error("offline");}),false);
  assert.equal(await sendControlCenterTelemetry(config,[],async()=>new Response(null,{status:503})),false);
});
