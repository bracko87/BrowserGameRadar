// Pending, rejected and expired creatives are not public. Account owners and administrators can preview them.
const creativeCache=new WeakMap<D1Database,Map<string,{bytes:Uint8Array<ArrayBuffer>;expires:number}>>();
export async function advertisingMedia(db:D1Database,id:string,accountId:string|null,admin:boolean,head=false){
 let cache=creativeCache.get(db);if(!cache){cache=new Map();creativeCache.set(db,cache);}
 const entry=cache.get(id);const cached=!head&&entry&&entry.expires>Date.now()?entry:undefined;
 if(entry&&!cached&&!head)cache.delete(id);
 const row=await db.prepare("SELECT m.mime,"+(head||cached?"length(m.data) AS byte_length":"m.data")+" FROM advertising_creative_media m JOIN advertising_requests r ON r.id=m.request_id JOIN public_game_details d ON d.game_id=r.game_id WHERE m.request_id=? AND r.creative_url='/ad-media/'||m.request_id AND (?=1 OR r.account_id=? OR (r.status='active' AND r.starts_at<=date('now') AND r.ends_at>date('now') AND d.listing_status='published' AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')))").bind(id,admin?1:0,accountId??"").first<{mime:string;data?:number[]|ArrayBuffer;byte_length?:number}>();
 if(!row||!["image/png","image/jpeg","image/webp"].includes(row.mime))return new Response(null,{status:404});
 if(cached&&Number(row.byte_length)!==cached.bytes.byteLength){cache.delete(id);return advertisingMedia(db,id,accountId,admin,head);}
 const bytes=head?null:cached?cached.bytes:Array.isArray(row.data)?Uint8Array.from(row.data):new Uint8Array(row.data!);
 if(bytes&&!cached&&bytes.byteLength<=3*1024*1024){while(cache.size>=8)cache.delete(cache.keys().next().value!);cache.set(id,{bytes,expires:Date.now()+60000});}
 return new Response(head?null:bytes,{headers:{"Content-Type":row.mime,"X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store","Content-Length":String(head?row.byte_length:bytes!.byteLength)}});
}
