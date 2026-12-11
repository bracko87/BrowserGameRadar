// One-time migration maintenance: no database binding, no write handlers, no secrets.
export default {
 fetch(){
  return new Response("Browser Game Radar is temporarily undergoing database maintenance. Please try again shortly.",{status:503,headers:{"Cache-Control":"no-store","Retry-After":"120","X-BGR-Cutover":"d1-frozen-v1","Content-Type":"text/plain; charset=utf-8"}});
 },
 async scheduled(){ /* The old scheduler is disabled; never write to D1. */ }
};
