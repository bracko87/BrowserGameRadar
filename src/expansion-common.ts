import { escapeHtml, page } from "./pages";
import { feedbackPage } from "./action-feedback";
import { getGame } from "./catalog";
import { InvalidSubmission } from "./submissions";
import { type HostedAccount } from "./hosted-accounts";
export const esc=escapeHtml;
export const now=()=>new Date().toISOString();
export const day=()=>now().slice(0,10);
export const uuid=/^[a-f0-9-]{36}$/;
export const visible="d.listing_status='published' AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')";
export const eligible=visible+" AND d.development_status='Released' AND d.website_verification_status='verified'";
export const screen=(title:string,html:string,status=200)=>page(title,'<div class="wrap interior"><h1>'+esc(title)+'</h1>'+html+'</div>',status);
export const fail=(msg:string,status=400)=>feedbackPage("Request not completed",msg,status,{next:status>=500?"Please try again later.":undefined,actions:[{label:"My Game Radar",href:"/account"},{label:"Homepage",href:"/"}]});
export const input=(label:string,name:string,value="",max=120,type="text",required=false)=>'<label>'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'"'+(required?' required':'')+'></label>';
export const area=(label:string,name:string,value="",max=5000)=>'<label>'+esc(label)+'<textarea name="'+name+'" maxlength="'+max+'" rows="5" required>'+esc(value)+'</textarea></label>';
export const hidden=(name:string,value:string)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
export const button=(label:string)=>'<button class="button primary" type="submit">'+esc(label)+'</button>';
export const checkbox=(name:string,value:string,label:string,checked=false)=>'<label><input type="checkbox" name="'+esc(name)+'" value="'+esc(value)+'"'+(checked?' checked':'')+'> '+esc(label)+'</label>';
export const startForm=(path:string)=>'<form method="post" class="card info-panel submission-preview" action="'+esc(path)+'">';
export const adminNav='<p><a href="/review-admin">Submissions</a> · <a href="/review-admin?section=news">News review</a> · <a href="/review-admin?section=promotion">Cross-promotion</a> · <a href="/review-admin?section=ads">Advertising</a> · <a href="/review-admin?section=awards">Awards</a></p>';
export const safeHttps=(value:string)=>{
 if(!value)return "";
 try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||u.hostname.endsWith(".")||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname))throw Error();return u.href;}catch{throw new InvalidSubmission("Use a valid public HTTPS address.");}
};
export async function represents(db:D1Database,a:HostedAccount,gameId:string){
 return !!await db.prepare("SELECT 1 FROM game_owners WHERE game_id=? AND account_id=?").bind(gameId,a.id).first();
}
export async function selectGames(db:D1Database,a:HostedAccount,owned:boolean,selected=""){
 const rows=await db.prepare("SELECT g.slug,g.title FROM games g JOIN public_game_details d ON d.game_id=g.id WHERE "+visible+(owned?" AND EXISTS(SELECT 1 FROM game_owners o WHERE o.game_id=g.id AND o.account_id=?)":"")+" ORDER BY g.title LIMIT 500").bind(...(owned?[a.id]:[])).all<{slug:string;title:string}>();
 return '<label>Game<select name="game" required><option value="">Select a game</option>'+rows.results.map(g=>'<option value="'+esc(g.slug)+'"'+(g.slug===selected?' selected':'')+'>'+esc(g.title)+'</option>').join("")+'</select></label>';
}
export async function selectedGame(db:D1Database,a:HostedAccount,slug:string,owned:boolean){
 const g=await getGame(db,false,slug);
 if(!g||owned&&!await represents(db,a,g.id))throw new InvalidSubmission("Select a published game you are authorized to represent.");
 return g;
}
export function cover(value:string|null){
 const src=value&&(/^\/(?:review-media|ad-media)\/[a-f0-9-]{36}$/.test(value)||/^https:\/\/[^\s]+$/.test(value))?value:value==="tennis"?"/art/tennis.svg":value==="cycling"?"/art/cycling.svg":"/brand/hero-radar.svg";
 return '<img class="market-cover" src="'+esc(src)+'" alt="" referrerpolicy="no-referrer" loading="lazy">';
}
export function validDate(s:string){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
