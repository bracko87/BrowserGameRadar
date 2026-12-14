import { escapeHtml as esc } from "./pages";
import { scheduledReleaseField } from "./automatic-releases";
import { submissionInput, validateSubmission, submissionGenres, submissionPlatforms, submissionStatuses, submissionModels, submissionModes, InvalidSubmission } from "./submissions";
import { adminScreen } from "./admin-layout";

type Details=ReturnType<typeof validateSubmission>["details"] & {adminRevision?:string;adminEditedAt?:string};
type Pending={id:string;title:string;developer:string;contact_email:string;details_json:string;status:string};
type Media={id:string;slot:string};
const slots=["logo","cover","screenshot_1","screenshot_2","screenshot_3"] as const;
const labels={logo:"Game logo",cover:"Cover image",screenshot_1:"Gameplay screenshot 1",screenshot_2:"Gameplay screenshot 2",screenshot_3:"Gameplay screenshot 3"};
const pendingWhere="intake_kind='owner_beta' AND status IN ('pending_email','pending_review') AND NOT EXISTS(SELECT 1 FROM submission_publications WHERE submission_id=game_submissions.id)";
export const validAdminSubmissionId=(id:string,demo=false)=>/^[a-f0-9-]{36}$/.test(id)||(demo&&id==="dev-demo-pending-submission");
const route=(id:string)=>"/review-admin?submission="+encodeURIComponent(id);
const hidden=(name:string,value:string)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
const field=(label:string,name:string,value:string,max:number,required=false,type="text")=>'<label>'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(value??"")+'" maxlength="'+max+'"'+(required?' required':'')+'></label>';
const area=(label:string,name:string,value:string,max:number,required=false)=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="'+(name==="description"?7:3)+'" maxlength="'+max+'"'+(required?' required':'')+'>'+esc(value??"")+'</textarea><small data-count="'+name+'"></small></label>';
const select=(label:string,name:string,values:readonly string[],current:string,required=false)=>'<label>'+esc(label)+'<select name="'+name+'"'+(required?' required':'')+'>'+(!required?'<option value="">Not specified</option>':"")+values.map(v=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(v)+'</option>').join("")+'</select></label>';
const checks=(label:string,name:string,values:readonly string[],selected:string[])=>'<fieldset><legend>'+esc(label)+'</legend><div class="submission-options admin-choice-grid">'+values.map(v=>'<label><input type="checkbox" name="'+name+'" value="'+esc(v)+'"'+(selected.includes(v)?' checked':'')+'> '+esc(v)+'</label>').join("")+'</div></fieldset>';
function imageUrl(d:Details,slot:typeof slots[number]){return slot==="logo"?d.logoUrl??"":slot==="cover"?d.coverUrl??"":d.screenshots?.[Number(slot.slice(-1))-1]??"";}
const urlField=(slot:typeof slots[number])=>slot==="logo"?"logo_url":slot==="cover"?"cover_url":slot;
export async function editPending(request:Request,db:D1Database,demo=false){
 const params=new URL(request.url).searchParams,id=params.get("submission")??"";
 const screen=(title:string,html:string,status=200)=>adminScreen(title,"submissions",html,status);
 if(!validAdminSubmissionId(id,demo))return screen("Submission unavailable","<p>Invalid submission.</p>",404);
 const row=await db.prepare("SELECT id,title,developer,contact_email,details_json,status FROM game_submissions WHERE id=? AND "+pendingWhere).bind(id).first<Pending>();
 if(!row)return screen("Submission unavailable",'<p>This submission is no longer pending. Use Manage published games to edit published listings.</p><a href="/review-admin">Return to submissions</a>',409);
 const d=JSON.parse(row.details_json) as Details;
 const {results:media}=await db.prepare("SELECT id,slot FROM submission_media WHERE submission_id=? ORDER BY slot").bind(id).all<Media>();
 if(request.method==="GET"){
  const genre=d.genre==="Idle & Incremental"?"Other":d.genre;
  const modes=(d.modes??[]).map(v=>v==="Singleplayer"?"Single-player":v);
  const pictures=slots.map(slot=>{
   const old=media.find(m=>m.slot===slot),url=imageUrl(d,slot),src=old?"/admin-media/"+old.id:/^https:\/\/[^\s]+$/.test(url)?url:"";
   return '<fieldset class="pending-image"><legend>'+labels[slot]+'</legend>'+(src?'<img class="admin-edit-preview" loading="lazy" referrerpolicy="no-referrer" src="'+esc(src)+'" alt="'+labels[slot]+' preview">':'<div class="admin-empty-image">No image submitted</div>')+field("Image URL",urlField(slot),url,1000,false,"url")+'<label>Upload replacement <small>PNG, JPEG or WebP · Max. 5 MB before compression'+(slot==="cover"?" · Recommended 1600 × 700 px":"")+'</small><input type="file" name="upload_'+slot+'" accept="image/png,image/jpeg,image/webp"></label><label><input type="checkbox" name="remove_'+slot+'" value="yes"> Remove current image</label></fieldset>';
  }).join("");
  return screen("Edit pending submission",'<div class="admin-section-intro"><p><a href="/review-admin?status=pending">← Back to pending submissions</a></p><h2>'+esc(row.title)+'</h2><p>Contact: '+esc(row.contact_email)+' · Awaiting review. The contact identity and submitter relationship cannot be changed here. Submitted as: '+(d.submissionRole==="community"?"Player / community member":"Owner / authorized representative")+'.</p></div>'+(params.get("saved")==="1"?'<p class="admin-success" role="status">Submission changes saved. Nothing has been published. <a href="/review-admin?status=pending">Return to review and approve</a>.</p>':'')+'<form method="post" enctype="multipart/form-data" action="'+route(id)+'" class="submission-preview admin-pending-form" id="owner-edit-form">'+hidden("revision",d.adminRevision??"")+'<section class="card info-panel admin-form-section"><h2>1. Game information</h2><div class="admin-field-grid">'+field("Game title","title",row.title,120,true)+field("Developer / studio","developer",row.developer,120,true)+'</div>'+area("Short description","short_description",d.shortDescription,300,true)+area("Full description","description",d.description,5000)+'</section><section class="card info-panel admin-form-section"><h2>2. Classification and release</h2><div class="admin-field-grid">'+select("Primary category","genre",submissionGenres,genre,true)+select("Business model","model",submissionModels,d.model)+select("Release status","status",submissionStatuses,d.status,true)+field("Release date / expected period","release_period",d.releasePeriod,100)+(d.autoReleaseEligible?scheduledReleaseField(d.autoReleaseDate):"")+field("Supported languages","languages",d.languages,250)+'</div>'+checks("Additional categories","additional_genre",submissionGenres,(d.additionalGenres??[]).map(v=>v==="Idle & Incremental"?"Other":v).filter(v=>v!==genre))+checks("Platforms","platform",submissionPlatforms,d.platforms??[])+checks("Game modes","mode",submissionModes,modes)+'</section><section class="card info-panel admin-form-section"><h2>3. Official links</h2><p>Check that these destinations belong to the game before approving it.</p>'+field("Official website","official_url",d.officialUrl,1000,false,"url")+field("Store page","store_url",d.storeUrl,1000,false,"url")+field("Trailer / video","video_url",d.videoUrl,1000,false,"url")+'</section><section class="card info-panel admin-form-section"><h2>4. Images</h2><p>Existing uploads are preserved unless you upload a replacement, change the image URL, or choose Remove. Choose only one replacement method per image.</p><div class="admin-edit-images">'+pictures+'</div></section><div class="admin-save-bar"><p id="owner-edit-status" role="status" hidden></p><p>Saving keeps the request private and pending.</p><button class="button primary" type="submit">Save pending changes</button> <a class="button secondary" href="/review-admin?status=pending">Cancel</a></div></form>');
 }
 if(request.method!=="POST")return screen("Method not allowed","<p>Use the edit form.</p>",405);
 if(request.headers.get("origin")!==new URL(request.url).origin)return screen("Request blocked","<p>Use the administrator form.</p>",403);
 try{
  const {form,media:uploads}=await submissionInput(request);
  if(form.get("revision")!==(d.adminRevision??""))return screen("Submission changed","<p>Another edit was saved. Reopen the form before making changes.</p><a href='"+route(id)+"'>Reload editor</a>",409);
  // Preserve contact identity and original permission evidence; these are not editable fields.
  form.set("email",row.contact_email);
  form.set("permission","yes");
  form.set("submission_role",d.submissionRole??"owner");
  if(!d.autoReleaseEligible)form.delete("auto_release_date");
  const input=validateSubmission(form,true),details={...d,...input.details,autoReleaseEligible:d.autoReleaseEligible===true&&input.details.autoReleaseEligible,permission:d.permission,submissionRole:d.submissionRole??"owner",submissionTermsVersion:d.submissionTermsVersion,adminRevision:crypto.randomUUID(),adminEditedAt:new Date().toISOString()};
  // Retain screenshot slots even when a preceding screenshot is empty.
  details.screenshots=[1,2,3].map(n=>{const value=(form.get("screenshot_"+n)??"").trim();return value?new URL(value).href:"";});
  const changes:D1PreparedStatement[]=[];
  for(const slot of slots){
   const upload=uploads.find(m=>m.slot===slot),remove=form.get("remove_"+slot)==="yes";
   const old=imageUrl(d,slot),next=imageUrl(details,slot);
   const replaced=next!==old;
   if(remove&&(upload||replaced&&next)||upload&&replaced&&next)throw new InvalidSubmission("Choose one replacement or removal for "+labels[slot]+".");
   if(upload||remove||replaced)changes.push(db.prepare("DELETE FROM submission_media WHERE submission_id=? AND slot=?").bind(id,slot));
   if(upload)changes.push(db.prepare("INSERT INTO submission_media(id,submission_id,slot,mime,data) VALUES (?,?,?,?,?)").bind(upload.id,id,slot,upload.mime,upload.data));
   if(remove||upload){if(slot==="logo")details.logoUrl="";else if(slot==="cover")details.coverUrl="";else details.screenshots[Number(slot.slice(-1))-1]="";}
  }
  // The NOT NULL/JSON constraint aborts the entire batch if approval, rejection,
  // or a different edit occurred after reading the submission.
  await db.batch([db.prepare("UPDATE game_submissions SET title=?,developer=?,details_json=CASE WHEN "+pendingWhere+" AND details_json=? THEN ? ELSE NULL END WHERE id=?").bind(input.title,input.developer,row.details_json,JSON.stringify(details),id),...changes]);
  return new Response(null,{status:303,headers:{Location:route(id)+"&saved=1"}});
 }catch(e){return screen("Changes not saved",'<p role="alert">'+esc(e instanceof InvalidSubmission?e.message:"The submission may have changed. Reopen the editor before retrying.")+'</p><p><a href="'+route(id)+'">Return to editor</a></p>',e instanceof InvalidSubmission?400:409);}
}
