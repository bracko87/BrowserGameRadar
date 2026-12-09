// Called only by scripts/dev-local.mjs after local migrations and catalogue import.
// Fictional accounts, editorial selection and moderation examples; never a production migration.
import { randomBytes, pbkdf2Sync } from "node:crypto";
export const demoPassword="LocalRadar2027!";
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
export function demoSeedSql(){
 const statements=[];
 // Remove only the preinstalled fictional moderation request and ownership fixture.
 statements.push("DELETE FROM game_submissions WHERE id='dev-demo-pending-submission' AND submitted_by_account_id='dev-demo-developer' AND NOT EXISTS(SELECT 1 FROM submission_publications WHERE submission_id=game_submissions.id)");
 statements.push("DELETE FROM game_owners WHERE game_id='owner-airlinerra' AND account_id='dev-demo-partner' AND verification_note='Synthetic local partnership test ownership' AND EXISTS(SELECT 1 FROM public_game_details WHERE game_id='owner-airlinerra' AND listing_status='suspended')");
 statements.push("DELETE FROM game_vote_events WHERE demo_only=1 AND EXISTS(SELECT 1 FROM public_game_details d WHERE d.game_id=game_vote_events.game_id AND d.listing_status='suspended')");
 statements.push("DELETE FROM game_vote_totals WHERE demo_only=1 AND EXISTS(SELECT 1 FROM public_game_details d WHERE d.game_id=game_vote_totals.game_id AND d.listing_status='suspended')");
 const users=[["dev-demo-developer","demo-developer@example.com","Demo Developer","developer","demo-developer"],["dev-demo-player","demo-player@example.com","Demo Player","player","demo-player"],["dev-demo-partner","demo-partner@example.com","Demo Partner","developer","demo-partner"]];
 for(const [id,email,name,role,username] of users){
   const salt=randomBytes(16),hash=pbkdf2Sync(demoPassword,salt,600000,32,"sha256").toString("hex");
   statements.push("INSERT OR IGNORE INTO accounts(id,email,display_name,role,password_salt,password_hash,password_iterations,email_verified_at,username) VALUES ("+[id,email,name,role,salt.toString("hex"),hash].map(quote).join(",")+",600000,strftime('%Y-%m-%dT%H:%M:%fZ','now'),"+quote(username)+")");
 }
 const tennis={shortDescription:"Create your own professional tennis player, compete in ATP and WTA tournaments, develop your skills and climb the world rankings.",description:"Create your own professional tennis player, compete in ATP and WTA tournaments, develop your skills and climb the world rankings. Experience live match tactics, national teams, sponsors and private life in a free-to-play multiplayer tennis management game.",platforms:["Browser"],genre:"Sports",additionalGenres:["Management"],model:"Free to play",modes:["Multiplayer"],languages:"English",status:"Released",releasePeriod:"",officialUrl:"https://tennislegacygame.com/",storeUrl:"",videoUrl:"",logoUrl:"",coverUrl:"",screenshots:[]};
 for(const [id,title,details] of [["dev-demo-tennis-submission","Tennis Legacy: Rise to Glory",tennis]]){
   statements.push("INSERT OR IGNORE INTO game_submissions(id,dedupe_key,title,developer,contact_email,details_json,status,email_verified_at,intake_kind,submitted_by_account_id,review_ready_at) SELECT "+[id,id,title,"Local Demo Studio","demo-developer@example.com",JSON.stringify(details)].map(quote).join(",")+",'pending_review',strftime('%Y-%m-%dT%H:%M:%fZ','now'),'owner_beta',a.id,strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM accounts a WHERE a.id='dev-demo-developer' AND a.role='developer' AND a.email_verified_at IS NOT NULL AND a.disabled_at IS NULL");
 }
 statements.push("INSERT OR IGNORE INTO submission_publications(submission_id,game_id,review_kind) SELECT s.id,g.id,'owner_beta' FROM game_submissions s CROSS JOIN games g WHERE s.id='dev-demo-tennis-submission' AND s.intake_kind='owner_beta' AND s.status IN ('pending_email','pending_review') AND g.id='owner-tennis-legacy' AND NOT EXISTS(SELECT 1 FROM submission_publications p WHERE p.game_id=g.id OR p.submission_id=s.id)");
 statements.push("INSERT OR IGNORE INTO game_owners(game_id,account_id,verified_at,verification_note) SELECT g.id,a.id,strftime('%Y-%m-%dT%H:%M:%fZ','now'),'Synthetic local development ownership' FROM games g CROSS JOIN accounts a WHERE g.id='owner-tennis-legacy' AND a.id='dev-demo-developer' AND a.role='developer' AND a.email_verified_at IS NOT NULL AND a.disabled_at IS NULL");
 statements.push("INSERT OR IGNORE INTO editorial_picks(selected_on,game_id) SELECT date('now'),g.id FROM games g JOIN public_game_details d ON d.game_id=g.id WHERE g.id='owner-tennis-legacy' AND d.listing_status='published' AND d.development_status='Released'");
 // Refresh only the known original seed description, not later local user edits.
 statements.push("UPDATE public_game_details SET description="+quote(tennis.description)+",short_description="+quote(tennis.shortDescription)+" WHERE game_id='owner-tennis-legacy' AND description="+quote("Create your own professional tennis player, develop your skills, compete in international tournaments and rise through the world rankings."));
 // Keep the retained game's local demonstration total; manually added games start at zero.
 statements.push("INSERT OR IGNORE INTO game_vote_totals(game_id,demo_only,total_votes) SELECT g.id,1,25+(random() & 1023) FROM games g JOIN public_game_details d ON d.game_id=g.id WHERE g.id='owner-tennis-legacy' AND d.listing_status='published' AND d.published_at IS NOT NULL AND d.published_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')");
 return statements.join(";\n")+";";
}
