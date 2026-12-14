import { escapeHtml, page } from "./pages";
import { feedbackPage } from "./action-feedback";
import { isUnreleased, requestedSchedule, validReleaseDate } from "./automatic-releases";
import { notifyAdministrator, guestPage, type GuestConfig } from "./guest-intake";

export const submissionGenres = ["Management","Sports","Simulation","Strategy","RPG","MMO","Action","Adventure","Racing","Puzzle","Survival","Casual","Sandbox","Other"] as const;
export const submissionPlatforms = ["Browser","Windows PC","macOS","Linux","Android","iOS","PlayStation","Xbox","Nintendo Switch"] as const;
export const submissionStatuses = ["Released","Early Access","Beta","Alpha","Coming Soon","In Development"] as const;
export const submissionModels = ["Free to play","Free without purchases","One-time purchase","Subscription","Other"] as const;
export const submissionModes = ["Single-player","Multiplayer","Online","Offline"] as const;

const maxBytes = 24 * 1024;
export class InvalidSubmission extends Error {}

export function submissionPilot(request: Request, preview: string, setting: string) {
  const host = new URL(request.url).hostname;
  return preview === "enabled" && setting === "enabled" && ["127.0.0.1","localhost","[::1]"].includes(host);
}

async function boundedBody(request: Request, limit: number, tooLarge = "Submission text exceeds 24 KiB. Shorten descriptions or links.") {
  const length = request.headers.get("content-length");
  if (length && Number(length) > limit) throw new InvalidSubmission(tooLarge);
  const reader = request.body?.getReader();
  if (!reader) throw new InvalidSubmission("Missing form data.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new InvalidSubmission(tooLarge);
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}
export async function readForm(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/x-www-form-urlencoded") throw new InvalidSubmission("Unsupported submission format.");
  const bytes = await boundedBody(request, maxBytes);
  let decoded: string;
  try { decoded = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes); }
  catch { throw new InvalidSubmission("Invalid form encoding."); }
  return new URLSearchParams(decoded);
}

type UploadedMedia = {id:string;slot:string;mime:string;data:ArrayBuffer};
export async function submissionInput(request:Request,advertising=false) {
  const type=request.headers.get("content-type")??"";
  if(!type.toLowerCase().startsWith("multipart/form-data;")) return {form:await readForm(request),media:[] as UploadedMedia[]};
  const bytes=await boundedBody(request,3*1024*1024,"Combined image upload exceeds 3 MiB. Enable JavaScript for automatic image compression, or reduce the image sizes.");
  let input:FormData;
  try { input=await new Response(bytes,{headers:{"Content-Type":type}}).formData(); } catch {throw new InvalidSubmission("Invalid upload format.");}
  const form=new URLSearchParams(),media:UploadedMedia[]=[];
  const slots=advertising?["banner"]:["logo","cover","screenshot_1","screenshot_2","screenshot_3"];
  for(const [name,value] of input.entries()) {
    if(typeof value==="string"){form.append(name,value);continue;}
    if(!value.size)continue;
    const slot=name.startsWith("upload_")?name.slice(7):"";
    if(!slots.includes(slot)||media.some(m=>m.slot===slot))throw new InvalidSubmission(advertising?"Upload only one banner image.":"Upload one image in each of the five available image fields.");
    const label=advertising?"Advertising banner":slot.startsWith("screenshot_")?"Gameplay screenshot "+slot.slice(-1):slot==="logo"?"Game logo":"Cover image";
    if(value.size>(advertising?2097152:524288))throw new InvalidSubmission(advertising?"Advertising banner exceeds 2 MiB. Please choose a smaller image.":label+" exceeds 512 KiB after compression. Please choose a smaller image.");
    const data=await value.arrayBuffer(),b=new Uint8Array(data);
    const png=b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
    const jpg=b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
    const webp=b.length>=12&&String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP";
    const mime=png?"image/png":jpg?"image/jpeg":webp?"image/webp":"";
    if(!mime||value.type!==mime)throw new InvalidSubmission(label+": choose a valid PNG, JPEG or WebP image.");
    media.push({id:crypto.randomUUID(),slot,mime,data});
  }
  if(new TextEncoder().encode(form.toString()).length>maxBytes)throw new InvalidSubmission("Submission text is too large.");
  return {form,media};
}
export function validateSubmission(form: URLSearchParams, hosted = false) {
  const names: Record<string,string> = {title:"Game title",developer:"Developer / studio",short_description:"Short description",description:"Full description",languages:"Supported languages",release_period:"Release date",email:"Contact email",official_url:"Official website",store_url:"Store page",video_url:"Video URL",logo_url:"Logo URL",cover_url:"Cover URL",screenshot_1:"Screenshot 1 URL",screenshot_2:"Screenshot 2 URL",screenshot_3:"Screenshot 3 URL",permission:"Submission terms acceptance",submission_role:"Relationship to the game"};
  const field = (name: string, max: number, required = false) => {
    const values = form.getAll(name);
    if (values.length > 1) throw new InvalidSubmission("Repeated form field.");
    const value = (values[0] ?? "").trim();
    const label=names[name] ?? name;
    if(value.length>max)throw new InvalidSubmission(label+" contains "+value.length+" characters. Maximum: "+max+".");
    if(required&&!value)throw new InvalidSubmission(label+" is required.");
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))throw new InvalidSubmission(label+" contains unsupported control characters.");
    return value;
  };
  const choice = (name: string, allowed: readonly string[], required = true) => {
    const value = field(name, 80, required);
    if (value && !allowed.includes(value)) throw new InvalidSubmission("Invalid selection.");
    return value;
  };
  const choices = (name: string, allowed: readonly string[], required = false) => {
    const values = form.getAll(name);
    if (values.length > allowed.length || values.some(value => !allowed.includes(value)) || (required && !values.length)) {
      throw new InvalidSubmission("Select valid platforms, genres and game modes.");
    }
    return [...new Set(values)];
  };
  const link = (name: string) => {
    const value = field(name, 1000);
    if (!value) return "";
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password || url.port || !url.hostname.includes(".") || url.hostname.endsWith(".") || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(url.hostname)) throw new Error();
      // Stored as unverified text only. Never fetch submitted URLs.
      return url.href;
    } catch { throw new InvalidSubmission("Links must be valid HTTPS addresses."); }
  };
  if (field("website_confirm", 100)) throw new InvalidSubmission("Submission rejected.");
  // Preserve old owner-only forms and existing integrations; explicit community submissions
  // never constitute an ownership or management claim.
  const submissionRole=choice("submission_role",["owner","community"],form.has("submission_role"))||"owner";
  if (field("permission", 3, true) !== "yes") throw new InvalidSubmission("Accept the game submission terms.");
  if(submissionRole==="community"&&form.get("ownership_claim")==="yes")throw new InvalidSubmission("Community submissions cannot claim ownership.");
  const title = field("title",120,true);
  const developer = field("developer",120,true);
  const email = field("email",254,true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InvalidSubmission("Enter a valid contact email.");
  // Local pilot deliberately accepts synthetic contacts only.
  if (!hosted && !email.endsWith(".invalid")) throw new InvalidSubmission("Use a synthetic email ending in .invalid for this local pilot.");
  if (hosted && email.endsWith(".invalid")) throw new InvalidSubmission("Enter a real contact email for the hosted beta.");
  const genre = choice("genre",submissionGenres);
  const platforms = choices("platform",submissionPlatforms,true);
  const status = choice("status",submissionStatuses);
  const officialUrl = link("official_url");
  const storeUrl = link("store_url");
  if (status === "Released" && !officialUrl && !storeUrl) throw new InvalidSubmission("Released games need an official website or store page.");
  const autoReleaseEligible=isUnreleased(status);
  const autoReleaseDate=requestedSchedule(form,status,autoReleaseEligible);
  if(autoReleaseDate&&(!validReleaseDate(autoReleaseDate)||(!officialUrl&&!storeUrl)))throw new InvalidSubmission("Automatic release requires an exact valid date and an official website or store page.");
  const details = {
    shortDescription: field("short_description",300,true),
    description: field("description",5000),
    platforms, genre,
    additionalGenres: choices("additional_genre",submissionGenres).filter(value => value !== genre),
    model: choice("model",submissionModels,false),
    modes: choices("mode",submissionModes),
    languages: field("languages",250),
    status,
    releasePeriod: autoReleaseDate||field("release_period",100),
    autoReleaseEligible, autoReleaseDate,
    officialUrl, storeUrl, videoUrl: link("video_url"),
    logoUrl: link("logo_url"), coverUrl: link("cover_url"),
    screenshots: [link("screenshot_1"),link("screenshot_2"),link("screenshot_3")].filter(Boolean),
    permission: true,
    submissionRole,
    submissionTermsVersion: form.has("submission_role")?"2026-12-09":undefined,
  };
  return { title, developer, email, details };
}

function result(title: string, message: string, status: number, registered=false) {
  return feedbackPage(title,message,status,{next:"Use your browser Back button to return to the form. Check your selected files before trying again.",actions:[{label:"Open submission form",href:registered?"/developer/submit":"/submit"},{label:registered?"My submissions":"Browse games",href:registered?"/developer/games":"/games"}]});
}

export type SubmissionIdentity = { id: string; email: string; role?:string };
export async function receiptDigest(value: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
  return Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("");
}
export async function receiveSubmission(request: Request, db: D1Database, identity?: SubmissionIdentity, hosted = false, guest?: GuestConfig) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return result("Submission blocked","Submit from the game submission page.",403);
  }
  try {
    const {form,media} = await submissionInput(request);
    // Account identity is taken exclusively from the authenticated session.
    if (identity) form.set("email", identity.email);
    const input = validateSubmission(form, hosted);
    if(input.details.autoReleaseDate&&input.details.autoReleaseDate<new Date().toISOString().slice(0,10))throw new InvalidSubmission("Choose today or a future automatic release date.");
    if(identity?.role==="player"&&input.details.submissionRole!=="community")throw new InvalidSubmission("Choose Player / community member for this account, or contact the administrator to verify developer status.");
    const keyBytes = new TextEncoder().encode(JSON.stringify([...(guest ? identity ? ["registered",identity.id] : ["public_guest"] : hosted ? ["owner_beta"] : []),input.email,input.title.normalize("NFKC").toLowerCase()]));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",keyBytes));
    const key = Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("");
    const receipt = identity || hosted || input.details.submissionRole==="community" ? null : Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,"0")).join("");
    const id=crypto.randomUUID();
    const existing=await db.prepare("SELECT id FROM game_submissions WHERE dedupe_key=?").bind(key).first<{id:string}>();
    if(existing){
      if(guest){
        await notifyAdministrator(db,guest,existing.id);
        return guestPage("Submission already received",identity?"Your matching submission has already been received. View its status in My Game Radar.":"Thank you. Your submission has already been received. Our administrator will contact you by email about the review if needed.",202,"",!!identity);
      }
      return result("Submission already received","A matching submission already exists.",409);
    }
    try {
      await db.batch([db.prepare("INSERT INTO game_submissions (id,dedupe_key,title,developer,contact_email,details_json,submitted_by_account_id,receipt_hash,intake_kind,public_guest,review_ready_at,status,email_verified_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,key,input.title,input.developer,input.email,JSON.stringify(input.details),identity?.id ?? null,receipt ? await receiptDigest(receipt) : null,hosted ? "owner_beta" : "local_test",guest&&!identity?1:0,guest?new Date().toISOString():null,guest&&identity?'pending_review':'pending_email',guest&&identity?new Date().toISOString():null),
        ...media.map(m=>db.prepare("INSERT INTO submission_media(id,submission_id,slot,mime,data) VALUES (?,?,?,?,?)").bind(m.id,id,m.slot,m.mime,m.data))]);
    } catch (error) {
      if(await db.prepare("SELECT id FROM game_submissions WHERE dedupe_key=?").bind(key).first()) return result("Submission already received","A matching submission already exists.",409);
      throw error;
    }
    if(guest){
      // The private queue is authoritative. Email failure must not make a visitor resubmit.
      await notifyAdministrator(db,guest,id);
      return guestPage("Submission received",identity?"Thank you for submitting a game. Our administrator will review it. You can track the decision in My Game Radar; no additional email verification is required. Once approved, you will receive the game’s voting link and website banner by email. For games you manage, these are also available under My Game Radar → My games.":"Thank you for submitting a game. Our administrator will review your submission and contact you by email about the decision. No email verification or account is required.",201,"",!!identity);
    }
    if(hosted) return page("Submission received", '<div class="wrap interior"><h1>Submission received</h1><p>Your game and images were saved to the hosted database. Your contact address is private. No verification email has been sent; owner review is required before publication.</p><p><a class="button primary" href="/review-admin">Review submission</a> <a href="/games">Browse games</a></p></div>',201);
    const message = "Your synthetic submission is stored privately and is pending email verification. No email was sent and no game was published. You can now review and publish it locally using the local review administrator.";
    if (receipt) return page("Test submission received", '<div class="wrap interior"><h1>Test submission received</h1><p>'+message+'</p><p>Save this one-time claim receipt privately. It allows a developer to request a claim, not to gain ownership.</p><code id="claim-receipt" style="overflow-wrap:anywhere">'+receipt+'</code><p><a href="/review-admin">Local review administrator</a> · <a href="/submit">Return to submission</a></p></div>',201);
    return page("Test submission received", '<div class="wrap interior"><h1>Test submission received</h1><p>'+message+'</p><a href="/developer/games">My submissions</a></div>',201);
  } catch (error) {
    if (error instanceof InvalidSubmission) return result("Check your submission",error.message,400,!!identity);
    return result("Submission unavailable","The submission could not be stored. Try again later.",503,!!identity);
  }
}
