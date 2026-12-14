// Dates are UTC calendar days. Only newly approved, opted-in listings may transition.
export const unreleasedStatuses=["Coming Soon","In Development","Alpha","Beta","Early Access"] as const;
export function isUnreleased(status:string){return unreleasedStatuses.some(s=>s===status);}
export function validReleaseDate(value:string){
 return /^\d{4}-\d{2}-\d{2}$/.test(value)&&value.slice(0,4)!=="0000"&&Number.isFinite(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
}
export function scheduledReleaseField(date?:string|null,hideInitially=false){
 const value=date&&validReleaseDate(date)?date:"";
 return '<label data-automatic-release'+(hideInitially?' hidden':'')+'>Automatic release date (optional)<small>For unreleased games only. The approved listing will become Released on this date (UTC, checked hourly). Clear this field to cancel; leave blank if the date is uncertain.</small><input type="date" name="auto_release_date" value="'+value+'"></label>';
}
export function requestedSchedule(form:URLSearchParams,status:string,eligible:boolean,previous?:string|null){
 if(!eligible||!isUnreleased(status))return "";
 return (form.has("auto_release_date")?form.get("auto_release_date")??"":previous??"").trim();
}
export const releaseDueSql="UPDATE public_game_details SET development_status='Released',upcoming=0,release_period=auto_release_date,auto_released_on=?,planned_release_date=NULL,auto_release_date=NULL,auto_release_eligible=0 WHERE auto_release_eligible=1 AND auto_release_date IS NOT NULL AND auto_release_date<=? AND listing_status='published' AND published_at IS NOT NULL AND published_at<=? AND development_status IN ('Coming Soon','In Development','Alpha','Beta','Early Access') AND website_verification_status='verified' AND official_url IS NOT NULL AND official_url<>''";
export async function releaseDueGames(db:D1Database,now=Date.now()){
 const date=new Date(now);
 if(!Number.isFinite(date.getTime()))throw new Error("Invalid release time");
 const stamp=date.toISOString();
 return db.prepare(releaseDueSql).bind(stamp.slice(0,10),stamp.slice(0,10),stamp).run();
}
