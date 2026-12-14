import {escapeHtml as esc,page} from "./pages";
type Action={label:string;href:string};
type FeedbackOptions={heading?:string;next?:string;actions?:Action[];kind?:"success"|"info"|"warning"|"error";extra?:string};
export function feedbackPanel(message:string,status=200,options:FeedbackOptions={}){
 const kind=options.kind??(status>=500?"error":status>=400?"warning":status===201?"success":"info");
 const label={success:"Completed",info:"Information",warning:"Action required",error:"Temporarily unavailable"}[kind];
 const mark={success:"✓",info:"i",warning:"!",error:"!"}[kind];
 const actions=(options.actions??[]).filter(a=>/^\/(?!\/)[^\s\\]*$/.test(a.href));
 return '<section class="card info-panel action-feedback action-feedback-'+kind+'" role="'+(status>=400?"alert":"status")+'"><div class="action-feedback-icon" aria-hidden="true">'+mark+'</div><div class="action-feedback-content"><span class="action-feedback-label">'+label+'</span>'+(options.heading?'<h2>'+esc(options.heading)+'</h2>':"")+'<p class="action-feedback-message">'+esc(message)+'</p>'+(options.next?'<p class="action-feedback-next">'+esc(options.next)+'</p>':"")+(options.extra??"")+(actions.length?'<div class="action-feedback-actions">'+actions.map((a,i)=>'<a class="button '+(i===0?"primary":"secondary")+'" href="'+esc(a.href)+'">'+esc(a.label)+'</a>').join("")+'</div>':"")+'</div></section>';
}
export function feedbackPage(title:string,message:string,status=200,options:FeedbackOptions={}){
 return page(title,'<div class="wrap interior"><h1>'+esc(title)+'</h1>'+feedbackPanel(message,status,options)+'</div>',status);
}
