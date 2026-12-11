import { escapeHtml, page } from "./pages";
import { readForm, InvalidSubmission } from "./submissions";

const cookieName = "nexus_pilot_session";
const iterations = 600000;
const sessionSeconds = 86400;
const hex = (bytes: Uint8Array) => Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const unhex = (value: string) => Uint8Array.from(value.match(/../g) ?? [], x=>parseInt(x,16));
const randomHex = (length: number) => hex(crypto.getRandomValues(new Uint8Array(length)));
const sha = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))));
const now = () => Math.floor(Date.now()/1000);
type Account = {id:string;email:string;display_name:string;role:"player"|"developer"|"admin";password_salt:string;password_hash:string;password_iterations:number;disabled_at:string|null;email_verified_at:string|null};

async function passwordHash(password: string, salt: string, count=iterations) {
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:unhex(salt),iterations:count},key,256)));
}
function equalHash(a: string,b: string) {
  if(a.length!==b.length) return false;
  let diff=0;
  for(let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
function cookie(request: Request, token: string, age: number) {
  // HTTP exception is strictly for the loopback synthetic pilot. Production is hard-disabled.
  return cookieName+"="+token+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+age+(new URL(request.url).protocol==="https:"?"; Secure":"");
}
function sessionToken(request: Request) {
  const values=(request.headers.get("cookie")??"").split(";").map(x=>x.trim()).filter(x=>x.startsWith(cookieName+"="));
  const token=values.length===1?values[0].slice(cookieName.length+1):"";
  return /^[a-f0-9]{64}$/.test(token)?token:null;
}
export async function currentAccount(request: Request,db:D1Database) {
  const token=sessionToken(request);
  if(!token) return null;
  return db.prepare("SELECT a.id,a.email,a.display_name,a.role,a.email_verified_at FROM accounts a JOIN account_sessions s ON s.account_id=a.id WHERE s.token_hash=? AND s.expires_at>? AND a.disabled_at IS NULL AND a.role IN ('player','developer')")
    .bind(await sha(token),now()).first<Pick<Account,"id"|"email"|"display_name"|"role"|"email_verified_at">>();
}
function response(title:string,html:string,status=200) {
  const r=page(title,'<div class="wrap interior"><h1>'+escapeHtml(title)+'</h1>'+html+'</div>',status);
  r.headers.set("Cache-Control","no-store");
  return r;
}
function redirect(location:string,setCookie?:string) {
  const headers=new Headers({Location:location,"Cache-Control":"no-store"});
  if(setCookie) headers.set("Set-Cookie",setCookie);
  return new Response(null,{status:303,headers});
}
function error(title:string,message:string,status:number) {
  return response(title,"<p>"+escapeHtml(message)+"</p><p><a href=\"/login\">Login</a> · <a href=\"/register\">Register</a></p>",status);
}
const notice="<p class=\"card info-panel\">Local account pilot only. Use a fictional name, synthetic .invalid email and a unique test password. No email verification is sent; no real user accounts or administrator privileges are available.</p>";
function formPage(register:boolean) {
  return response(register?"Create a test account":"Login",notice+
    '<form class="card info-panel submission-preview" method="post" action="'+(register?"/register":"/login")+'">'+
    (register?'<label>Display name <input name="display_name" maxlength="80" required></label><label>Account type <select name="role"><option value="player">Player</option><option value="developer">Developer</option></select></label>':'')+
    '<label>Email <input type="email" name="email" maxlength="254" autocomplete="username" required></label><label>Password <input type="password" name="password" minlength="8" maxlength="128" autocomplete="'+(register?"new-password":"current-password")+'" required></label>'+
    '<button class="button primary" type="submit">'+(register?"Create test account":"Login to test account")+'</button></form><p><a href="'+(register?"/login":"/register")+'">'+(register?"Already registered? Login":"Create a test account")+'</a></p>');
}
function field(form:URLSearchParams,name:string,max:number,min=1) {
  const values=form.getAll(name);
  if(values.length!==1||values[0].length<min||values[0].length>max) throw new InvalidSubmission("Check required account fields.");
  return values[0];
}
function credentials(form:URLSearchParams) {
  const email=field(form,"email",254).trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.invalid$/.test(email)) throw new InvalidSubmission("Use a synthetic email ending in .invalid.");
  return {email,password:field(form,"password",128,8)};
}
async function allowAttempt(db:D1Database,key:string) {
  const t=now(), window=t-600;
  const row=await db.prepare("INSERT INTO account_login_limits(key_hash,window_start,attempts) VALUES (?,?,1) ON CONFLICT(key_hash) DO UPDATE SET attempts=CASE WHEN account_login_limits.window_start<=? THEN 1 ELSE account_login_limits.attempts+1 END, window_start=CASE WHEN account_login_limits.window_start<=? THEN excluded.window_start ELSE account_login_limits.window_start END RETURNING attempts")
    .bind(await sha(key),t,window,window).first<{attempts:number}>();
  return !!row&&row.attempts<=5;
}
export const accountPaths = new Set(["/register","/login","/logout","/account","/developer"]);
export async function accountRoute(request:Request,db:D1Database) {
  const path=new URL(request.url).pathname;
  try {
    if(request.method==="GET") {
      if(path==="/register"||path==="/login") return formPage(path==="/register");
      if(path==="/logout") return error("Method not allowed","Use the logout button in your account.",405);
      const account=await currentAccount(request,db);
      if(!account) return redirect("/login");
      if(path==="/developer"&&account.role!=="developer") return error("Access denied","Developer account required.",403);
      return response(path==="/developer"?"Developer Center":"My Game Radar",notice+
        '<section class="card info-panel"><h2>Welcome, '+escapeHtml(account.display_name)+'</h2><p>Account role: '+escapeHtml(account.role)+'</p><p>Email verification: pending</p>'+
        (account.role==="developer"?'<p><a href="/developer">Developer Center</a></p><p><a href="/developer/games">My games and submissions</a> · <a href="/developer/submit">Submit a game</a> · <a href="/developer/claim">Request ownership</a></p><p>All claims require review. News publishing is not yet enabled.</p>':'<p>Game following and notifications are planned.</p>')+
        '<p><a href="/account">My Game Radar</a></p><form method="post" action="/logout"><button type="submit" class="button secondary">Logout</button></form></section>');
    }
    if(request.method!=="POST"||!["/register","/login","/logout"].includes(path)) return error("Method not allowed","Unsupported account action.",405);
    if(request.headers.get("origin")!==new URL(request.url).origin) return error("Request blocked","Use the local account page.",403);
    if(path==="/logout") {
      const token=sessionToken(request);
      if(token) await db.prepare("DELETE FROM account_sessions WHERE token_hash=?").bind(await sha(token)).run();
      return redirect("/login",cookie(request,"",0));
    }
    const form=await readForm(request);
    const {email,password}=credentials(form);
    if(!await allowAttempt(db,path+":"+email)) return error("Too many attempts","Try again after the local ten-minute limit.",429);
    if(path==="/register") {
      const role=field(form,"role",20);
      if(role!=="player"&&role!=="developer") throw new InvalidSubmission("Choose player or developer.");
      const displayName=field(form,"display_name",80).trim();
      if(!displayName||/[\u0000-\u001f\u007f]/.test(displayName)) throw new InvalidSubmission("Enter a valid fictional display name.");
      const salt=randomHex(16);
      const inserted=await db.prepare("INSERT INTO accounts(id,email,display_name,role,password_salt,password_hash,password_iterations) VALUES (?,?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING")
        .bind(crypto.randomUUID(),email,displayName,role,salt,await passwordHash(password,salt),iterations).run();
      if(!inserted.meta.changes) return error("Account not created","Use another test email or login to your existing account.",409);
      return redirect("/login");
    }
    const account=await db.prepare("SELECT * FROM accounts WHERE email=?").bind(email).first<Account>();
    const allowed=account&&account.disabled_at===null&&["player","developer"].includes(account.role);
    const hash=await passwordHash(password,allowed?account.password_salt:"00000000000000000000000000000000",allowed?account.password_iterations:iterations);
    if(!allowed||!equalHash(hash,account.password_hash)) return error("Login failed","Invalid email or password.",401);
    const token=randomHex(32), previous=sessionToken(request), t=now();
    if(previous) await db.prepare("DELETE FROM account_sessions WHERE token_hash=?").bind(await sha(previous)).run();
    await db.prepare("INSERT INTO account_sessions(token_hash,account_id,expires_at,created_at) VALUES (?,?,?,?)").bind(await sha(token),account.id,t+sessionSeconds,t).run();
    await db.prepare("DELETE FROM account_login_limits WHERE key_hash=?").bind(await sha(path+":"+email)).run();
    return redirect("/account",cookie(request,token,sessionSeconds));
  } catch(e) {
    if(e instanceof InvalidSubmission) return error("Check account details",e.message,400);
    return error("Account unavailable","The local account action could not be completed.",503);
  }
}
