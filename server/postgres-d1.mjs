// Node-side PostgreSQL adapter for the D1-shaped interface.
// SQL dialect conversion is separate; only placeholders are translated here.
import {createHash} from "node:crypto";
import {AsyncLocalStorage} from "node:async_hooks";
const transferContext=new AsyncLocalStorage();
export async function monitorRequest(request,handler){
 if(process.env.BGR_DB_TRANSFER_MONITOR!=="enabled")return handler();
 const path=new URL(request.url).pathname;
 const route=/^\/(review-media|ad-media|admin-media)\//.test(path)?"/"+path.split("/")[1]+"/:id":/^\/games\//.test(path)?"/games/:slug":/^\/categories\//.test(path)?"/categories/:slug":["/","/games","/rankings","/news","/categories","/coming-soon","/new-games","/new-games/released","/new-games/upcoming","/advertise","/awards","/cross-promotion","/health","/login","/register","/submit","/review-admin","/account","/game/vote","/game/visit"].includes(path)?path:"other";
 const state={route,traffic:request.headers.get("x-bgr-traffic-class")==="browser-like"?"browser-like":"other",method:request.method,queries:0,payloadBytes:0,binaryBytes:0,queryMs:0};
 return transferContext.run(state,async()=>{const start=performance.now();try{return await handler();}finally{console.info("BGR_DB_REQUEST",JSON.stringify({...state,estimatedTextWirePayloadBytes:state.payloadBytes+state.binaryBytes,durationMs:Math.round(performance.now()-start)}));}});
}
const statements=new WeakMap();
// Approximate returned payload, not Neon wire billing. Never log SQL, binds or row values.
function observeTransfer(owner,compiled,result,duration){
 if(!owner.monitorTransfer)return;
 try{
  let bytes=0,binaryBytes=0;
  for(const row of result.rows??[])for(const value of Object.values(row)){
   if(value==null)continue;
   if(value instanceof Uint8Array){bytes+=value.byteLength;binaryBytes+=value.byteLength;}
   else if(typeof value==="string")bytes+=Buffer.byteLength(value);
   else bytes+=Buffer.byteLength(JSON.stringify(value)??"");
  }
  const key=createHash("sha256").update(compiled.text).digest("hex").slice(0,16);
  const state=transferContext.getStore();
  if(state){state.queries++;state.payloadBytes+=bytes;state.binaryBytes+=binaryBytes;state.queryMs+=Math.round(duration);}
  console.info("BGR_DB_TRANSFER",JSON.stringify({query:key,rows:result.rows?.length??0,payloadBytes:bytes,binaryBytes,queryMs:Math.round(duration)}));
 }catch{/* Observability must never break a query. */}
}

export function compileSql(sql) {
 if(typeof sql!=="string"||!sql.trim())throw new TypeError("SQL must be nonempty");
 let i=0,index=0,out="",terminated=false;
 const refs=new Set();
 while(i<sql.length){
  const c=sql[i],n=sql[i+1];
  if(/\s/.test(c)){out+=c;i++;continue;}
  if(c==="-"&&n==="-"){
   let end=sql.indexOf("\n",i+2);if(end<0)end=sql.length;
   out+=sql.slice(i,end);i=end;continue;
  }
  if(c==="/"&&n==="*"){
   let depth=1,end=i+2;
   while(end<sql.length&&depth){if(sql.slice(end,end+2)==="/*"){depth++;end+=2;}else if(sql.slice(end,end+2)==="*/"){depth--;end+=2;}else end++;}
   if(depth)throw Error("Unterminated SQL comment");
   out+=sql.slice(i,end);i=end;continue;
  }
  if(terminated)throw Error("Multiple SQL statements are not supported; use batch()");
  if(c===";"){terminated=true;out+=c;i++;continue;}
  if(c==="'"||c==='"'){
   const start=i++;let closed=false;
   while(i<sql.length){if(sql[i]===c){if(sql[i+1]===c){i+=2;continue;}i++;closed=true;break;}i++;}
   if(!closed)throw Error("Unterminated SQL quote");
   out+=sql.slice(start,i);continue;
  }
  if(c==="$"){
   const dollar=/^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/.exec(sql.slice(i));
   if(dollar){
    const tag=dollar[0],end=sql.indexOf(tag,i+tag.length);
    if(end<0)throw Error("Unterminated SQL dollar quote");
    out+=sql.slice(i,end+tag.length);i=end+tag.length;continue;
   }
   if(/^\$\d+/.test(sql.slice(i)))throw Error("Use D1-style ? placeholders");
  }
  if(c==="?"){
   const digits=/^\d+/.exec(sql.slice(i+1));
   if(digits){
    const p=Number(digits[0]);
    if(!Number.isSafeInteger(p)||p<1||p>65535)throw Error("Invalid SQL parameter number");
    index=Math.max(index,p);refs.add(p);out+="$"+p;i+=1+digits[0].length;
   }else{index++;if(index>65535)throw Error("Too many SQL parameters");refs.add(index);out+="$"+index;i++;}
   continue;
  }
  if(c.charCodeAt(0)===96||c==="[")throw Error("Unsupported SQL identifier syntax");
  out+=c;i++;
 }
 if(refs.size!==index)throw Error("SQL parameter numbering contains gaps");
 return {text:out,parameterCount:index};
}
function boundValue(value){
 if(value===null||typeof value==="string")return value;
 if(typeof value==="number"&&Number.isFinite(value)&&(!Number.isInteger(value)||Number.isSafeInteger(value)))return value;
 if(typeof value==="boolean")return value?1:0;
 if(value instanceof ArrayBuffer)return Buffer.from(new Uint8Array(value));
 if(ArrayBuffer.isView(value))return Buffer.from(new Uint8Array(value.buffer,value.byteOffset,value.byteLength));
 if(Array.isArray(value)&&value.every(x=>Number.isInteger(x)&&x>=0&&x<=255))return Buffer.from(value);
 throw TypeError("Unsupported database bind value");
}
function normalizeValue(value,oid){
 if((oid===20||oid===1700)&&typeof value==="string"){
  const n=Number(value);
  if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER||(/^[-+]?\d+$/.test(value)&&!Number.isSafeInteger(n)))throw Error("Database numeric value exceeds safe JavaScript range");
  return n;
 }
 if(value instanceof Uint8Array)return Array.from(value);
 return value;
}
function normalize(result){
 const columns=result.fields??[];
 const rows=(result.rows??[]).map(row=>Object.fromEntries(Object.entries(row).map(([name,value])=>[name,normalizeValue(value,columns.find(c=>c.name===name)?.dataTypeID)])));
 return {rows,columns,changes:/^(INSERT|UPDATE|DELETE|MERGE)$/.test(result.command??"")?result.rowCount??0:0,read:result.command==="SELECT"?result.rowCount??rows.length:0};
}
function response(data,duration){
 return {success:true,results:data.rows,meta:{duration,changes:data.changes,rows_read:data.read,rows_written:data.changes,changed_db:data.changes>0}};
}
class Prepared {
 constructor(owner,compiled,values){statements.set(this,{owner,compiled,values});}
 bind(...values){
  const {owner,compiled}=statements.get(this);
  if(values.length!==compiled.parameterCount)throw Error("SQL bind count mismatch: expected "+compiled.parameterCount+", received "+values.length);
  return new Prepared(owner,compiled,values.map(boundValue));
 }
 async all(){return await execute(this);}
 async run(){return await execute(this);}
 async first(column){
  const result=await execute(this);
  if(!result.results.length)return null;
  const row=result.results[0];
  if(column===undefined)return row;
  if(!Object.hasOwn(row,column))throw Error("Requested database column does not exist");
  return row[column];
 }
 async raw(options={}){
  const {data}=await queryPrepared(this);
  const names=data.columns.map(c=>c.name);
  const rows=data.rows.map(r=>names.map(name=>r[name]));
  return options.columnNames?[names,...rows]:rows;
 }
}
async function queryPrepared(statement,client){
 const {owner,compiled,values}=statements.get(statement)??{};
 if(!owner)throw TypeError("Expected adapter prepared statement");
 if(values.length!==compiled.parameterCount)throw Error("SQL statement has unbound parameters");
 const started=performance.now();
 const result=await (client??owner.pool).query(compiled.text,values);
 observeTransfer(owner,compiled,result,performance.now()-started);
 return {data:normalize(result),duration:performance.now()-started};
}
async function execute(statement,client){
 const {data,duration}=await queryPrepared(statement,client);
 return response(data,duration);
}
export function createPostgresDatabase(pool,{translateSql=sql=>sql}={}){
 if(!pool||typeof pool.query!=="function"||typeof pool.connect!=="function")throw TypeError("A PostgreSQL pool is required");
 if(typeof translateSql!=="function")throw TypeError("SQL translator must be a function");
 const owner={pool,monitorTransfer:process.env.BGR_DB_TRANSFER_MONITOR==="enabled"};
 return Object.freeze({
  prepare(sql){return new Prepared(owner,compileSql(translateSql(sql)),[]);},
  async batch(items){
   if(!Array.isArray(items))throw TypeError("Batch must be an array");
   for(const item of items){
    const state=statements.get(item);
    if(!state||state.owner!==owner)throw TypeError("Batch contains a statement from another database");
    if(state.values.length!==state.compiled.parameterCount)throw Error("Batch contains unbound parameters");
   }
   if(!items.length)return [];
   const client=await pool.connect();let destroy=false;
   try{
    await client.query("BEGIN");
    const results=[];
    for(const item of items)results.push(await execute(item,client));
    await client.query("COMMIT");
    return results;
   }catch(error){
    try{await client.query("ROLLBACK");}catch{destroy=true;}
    throw error;
   }finally{client.release(destroy);}
  }
 });
}
