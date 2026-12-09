// Email-safe layout: table structure and inline styles, no script, remote assets or tracking.
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
export type MailDesign={kind:"approved"|"rejected"|"admin"|"signin"|"setup"|"community";url?:string;label?:string;game?:string};
const themes={
 community:{tag:"COMMUNITY UPDATE",heading:"Your Browser Game Radar activity",color:"#176b40",bg:"#e9f6ed"},
 approved:{tag:"GAME APPROVED",heading:"Your game is now live!",color:"#176b40",bg:"#e9f6ed"},
 rejected:{tag:"SUBMISSION REVIEW",heading:"An update on your submission",color:"#855b17",bg:"#fff4de"},
 admin:{tag:"ADMINISTRATOR NOTICE",heading:"A new game awaits review",color:"#176b40",bg:"#e9f6ed"},
 setup:{tag:"ACCOUNT SECURITY",heading:"Set your account password",color:"#176b40",bg:"#e9f6ed"},
 signin:{tag:"ACCOUNT SECURITY",heading:"Sign in to My Game Radar",color:"#176b40",bg:"#e9f6ed"}
};
export function emailHtml(body:string,design:MailDesign){
 const theme=themes[design.kind];
 // Only server-built, first-party HTTPS destinations are allowed as buttons.
 let target="";
 try{const u=new URL(design.url??"");if(["https://www.browsergameradar.com","https://browsergameradar.netlify.app"].includes(u.origin)&&!u.username&&!u.password)target=u.href;}catch{}
 // For sign-in only, omit the duplicate standalone URL from HTML when a valid button exists.
 // The original body remains unchanged in the transport's plain-text alternative.
 const htmlBody=(design.kind==="signin"||design.kind==="setup")&&target&&design.label
  ?body.split(/\r?\n/).filter(line=>line.trim()!==target).join("\n").replace(/\n{3,}/g,"\n\n").replace("Open this link to create or access your account:","Use the secure button below to create or access your account.").replace("Open this link to set or reset your password:","Use the secure button below to set or reset your password.")
  :body;
 // Preserve administrator-edited text verbatim, but render all submitted content as text.
 const content=htmlBody.trim().split(/\r?\n\s*\r?\n/).map(p=>'<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#304454;overflow-wrap:anywhere;">'+esc(p).replace(/\r?\n/g,"<br>")+"</p>").join("");
 const button=target&&design.label?'<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 8px;"><tr><td bgcolor="#176b40" style="border-radius:6px;"><a href="'+esc(target)+'" style="display:inline-block;padding:13px 22px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;">'+esc(design.label)+'</a></td></tr></table>':"";
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"></head><body style="margin:0;padding:0;background:#f1f3f5;font-family:Arial,Helvetica,sans-serif;color:#142532;">'+
 '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f1f3f5"><tr><td align="center" style="padding:28px 12px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #dce3e6;border-radius:10px;">'+
 '<tr><td bgcolor="#11202e" style="padding:24px 30px;border-radius:9px 9px 0 0;"><a href="https://www.browsergameradar.com/" style="font-size:23px;line-height:1.25;font-weight:bold;color:#ffffff;text-decoration:none;">Browser Game <span style="color:#80d5a3;">Radar</span></a><p style="margin:7px 0 0;color:#c5d5df;font-size:12px;">Discover games. Support developers.</p></td></tr>'+
 '<tr><td style="padding:30px;"><span style="display:inline-block;padding:7px 11px;background:'+theme.bg+';color:'+theme.color+';font-size:11px;font-weight:bold;letter-spacing:1px;border-radius:4px;">'+theme.tag+'</span><h1 style="font-size:25px;line-height:1.3;margin:18px 0 18px;color:#142532;">'+theme.heading+'</h1>'+
 (design.game?'<p style="margin:0 0 20px;padding:13px 16px;border:1px solid #dce3e6;border-left:3px solid #176b40;background:#f7f9fa;font-size:16px;font-weight:bold;color:#142532;overflow-wrap:anywhere;">'+esc(design.game)+'</p>':"")+content+button+'</td></tr>'+
 '<tr><td bgcolor="#f7f9fa" style="padding:20px 30px;border-top:1px solid #dce3e6;border-radius:0 0 9px 9px;font-size:12px;line-height:1.6;color:#546777;"><strong style="color:#142532;">Browser Game Radar</strong><br><a href="https://www.browsergameradar.com/" style="color:#176b40;">www.browsergameradar.com</a> &nbsp;·&nbsp; <a href="https://www.browsergameradar.com/privacy" style="color:#176b40;">Privacy</a><p style="margin:10px 0 0;">This is a service email related to your account or game submission.</p></td></tr></table></td></tr></table></body></html>';
}
