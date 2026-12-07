import { currentAccount } from "./accounts";
import { escapeHtml, page } from "./pages";
import { submissionPage } from "./public-pages";
import { readForm, InvalidSubmission, receiptDigest, receiveSubmission } from "./submissions";

export const developerPaths = new Set(["/developer/games","/developer/submit","/developer/claim"]);
type Identity = NonNullable<Awaited<ReturnType<typeof currentAccount>>>;
const notice = '<p class="card info-panel">Local synthetic pilot. Requests do not verify email, transfer ownership or publish games. Administrator review is not yet enabled.</p>';
function view(title:string,html:string,status=200) {
  return page(title,'<div class="wrap interior"><h1>'+escapeHtml(title)+'</h1>'+notice+html+'<p><a href="/developer">Developer Center</a></p></div>',status);
}
function fail(message:string,status:number) { return view("Developer request",'<p>'+escapeHtml(message)+'</p>',status); }
function field(form:URLSearchParams,name:string,max:number,min=1) {
  const values=form.getAll(name);
  if(values.length!==1) throw new InvalidSubmission("Check required claim fields.");
  const value=values[0].trim();
  if(value.length<min||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) throw new InvalidSubmission("Check required claim fields.");
  return value;
}
async function myGames(db:D1Database, account:Identity) {
  const [submitted,claims,owned] = await Promise.all([
    db.prepare("SELECT s.title, CASE WHEN p.game_id IS NOT NULL THEN 'published locally' ELSE s.status END AS status FROM game_submissions s LEFT JOIN submission_publications p ON p.submission_id=s.id WHERE s.submitted_by_account_id=? ORDER BY s.created_at DESC LIMIT 100").bind(account.id).all<{title:string;status:string}>(),
    db.prepare("SELECT COALESCE(g.title,s.title) AS title,c.status FROM game_ownership_claims c LEFT JOIN games g ON g.id=c.game_id LEFT JOIN game_submissions s ON s.id=c.submission_id WHERE c.account_id=? ORDER BY c.created_at DESC LIMIT 100").bind(account.id).all<{title:string;status:string}>(),
    db.prepare("SELECT g.title,g.slug FROM game_owners o JOIN games g ON g.id=o.game_id JOIN accounts a ON a.id=o.account_id WHERE o.account_id=? AND a.email_verified_at IS NOT NULL AND a.disabled_at IS NULL AND a.role='developer' ORDER BY g.title LIMIT 100").bind(account.id).all<{title:string;slug:string}>()
  ]);
  const rows=(items:{title:string;status:string}[])=>items.length?'<ul>'+items.map(x=>'<li>'+escapeHtml(x.title)+' — '+escapeHtml(x.status)+'</li>').join("")+'</ul>':'<p class="muted">None yet.</p>';
  return view("My games and submissions",
    '<p><a class="button primary" href="/developer/submit">Submit a game</a> <a class="button secondary" href="/developer/claim">Request ownership</a></p>'+
    '<section class="card info-panel"><h2>My submissions</h2>'+rows(submitted.results)+'</section>'+
    '<section class="card info-panel"><h2>My ownership requests</h2>'+rows(claims.results)+'</section>'+
    '<section class="card info-panel"><h2>Verified owned games</h2>'+(owned.results.length?'<ul>'+owned.results.map(g=>'<li><a href="/games/'+escapeHtml(encodeURIComponent(g.slug))+'">'+escapeHtml(g.title)+'</a></li>').join("")+'</ul>':'<p class="muted">No verified ownership yet.</p>')+'</section>');
}
function claimForm() {
  const form=(kind:string,label:string,input:string)=>'<form class="card info-panel submission-preview" method="post" action="/developer/claim"><h2>'+label+'</h2><input type="hidden" name="kind" value="'+kind+'">'+input+'<label>Explain your ownership and evidence (do not enter secrets)<textarea name="evidence" required minlength="10" maxlength="2000" rows="4"></textarea></label><button class="button primary" type="submit">Request review</button></form>';
  return view("Request game ownership",
    form("game","Claim an existing listing",'<label>Game profile slug <input name="slug" required maxlength="80" placeholder="my-game"></label><p>Use the final part of the game profile URL. Claiming is subject to independent review.</p>')+
    form("submission","Claim a guest submission",'<label>Private claim receipt <input name="receipt" type="password" required minlength="64" maxlength="64" autocomplete="off"></label><p>Use the receipt displayed when the guest form was submitted, and register with the same synthetic email.</p>'));
}
async function claim(request:Request,db:D1Database,account:Identity) {
  const form=await readForm(request);
  const kind=field(form,"kind",20);
  const evidence=field(form,"evidence",2000,10);
  let game:string|null=null,submission:string|null=null;
  if(kind==="game") {
    const slug=field(form,"slug",80);
    if(!/^[a-z0-9-]+$/.test(slug)) throw new InvalidSubmission("Enter a valid game slug.");
    const found=await db.prepare("SELECT g.id FROM games g JOIN public_game_details d ON d.game_id=g.id WHERE g.slug=? AND d.listing_status='published' AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(slug).first<{id:string}>();
    if(!found) return fail("No eligible published listing found.",404);
    game=found.id;
  } else if(kind==="submission") {
    const receipt=field(form,"receipt",64,64);
    if(!/^[a-f0-9]{64}$/.test(receipt)) return fail("No matching claimable submission.",404);
    const found=await db.prepare("SELECT id FROM game_submissions WHERE receipt_hash=? AND contact_email=? AND submitted_by_account_id IS NULL AND status IN ('pending_email','pending_review')").bind(await receiptDigest(receipt),account.email).first<{id:string}>();
    if(!found) return fail("No matching claimable submission.",404);
    submission=found.id;
  } else throw new InvalidSubmission("Select a valid claim type.");
  // A pending claim never writes game_owners or mutates a submission or public game.
  const inserted=await db.prepare("INSERT INTO game_ownership_claims(id,account_id,game_id,submission_id,evidence) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING").bind(crypto.randomUUID(),account.id,game,submission,evidence).run();
  if(!inserted.meta.changes) return fail("A pending request already exists.",409);
  return new Response(null,{status:303,headers:{Location:"/developer/games","Cache-Control":"no-store"}});
}
export async function developerRoute(request:Request,db:D1Database,intake:boolean) {
  const path=new URL(request.url).pathname;
  try {
    const account=await currentAccount(request,db);
    if(!account) return new Response(null,{status:303,headers:{Location:"/login","Cache-Control":"no-store"}});
    if(account.role!=="developer") return fail("Developer account required.",403);
    if(request.method==="GET") {
      if(path==="/developer/games") return await myGames(db,account);
      if(path==="/developer/claim") return claimForm();
      if(path==="/developer/submit") return intake?submissionPage(true,true):fail("Local submission pilot is disabled.",403);
    }
    if(request.method!=="POST") return fail("Method not allowed.",405);
    if(request.headers.get("origin")!==new URL(request.url).origin) return fail("Request blocked.",403);
    if(path==="/developer/submit") return intake?receiveSubmission(request,db,account):fail("Local submission pilot is disabled.",403);
    if(path==="/developer/claim") return await claim(request,db,account);
    return fail("Method not allowed.",405);
  } catch(error) {
    if(error instanceof InvalidSubmission) return fail(error.message,400);
    return fail("Developer action unavailable.",503);
  }
}
