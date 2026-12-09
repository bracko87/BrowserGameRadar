import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
const base=new URL("../migrations/",import.meta.url),production=new URL("../migrations-production/",import.meta.url);
test("community migration parity, historical ballots, portal cap and moderation trigger",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON");
  for(const name of readdirSync(base).filter(n=>n.endsWith(".sql")).sort()){
   if(name.startsWith("0018"))break;
   db.exec(readFileSync(new URL(name,base),"utf8"));
  }
  db.exec(readFileSync(new URL("../imports/nexus-005-authorized-catalogue.sql",import.meta.url),"utf8"));
  const events=db.prepare("INSERT INTO game_vote_events(game_id,account_id,vote_day,demo_only) VALUES (?,?,?,?)");
  events.run("owner-tennis-legacy","historical","2026-12-01",0);
  events.run("owner-airlinerra","historical","2026-12-01",0);
  const name="0018_community_expansion.sql",migration=readFileSync(new URL(name,base),"utf8");
  assert.equal(migration,readFileSync(new URL(name,production),"utf8"));
  db.exec(migration);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_vote_events").get().n,2);
  assert.equal(events.run("owner-tennis-legacy","new-voter","2026-12-09",0).changes,1);
  assert.equal(events.run("owner-airlinerra","new-voter","2026-12-09",0).changes,0);
  assert.equal(events.run("owner-airlinerra","new-voter","2026-12-10",0).changes,1);
  assert.equal(events.run("owner-airlinerra","new-voter","2026-12-09",1).changes,1);
  db.prepare("INSERT INTO accounts(id,email,display_name,role,password_salt,password_hash,password_iterations,email_verified_at,username) VALUES (?,?,?,?,?,?,?,?,?)").run("test-author","author@example.com","Test author","developer","a".repeat(32),"b".repeat(64),600000,"2026-12-09T00:00:00.000Z","test-author");
  db.prepare("INSERT INTO news_review(id,game_id,account_id,article_id,title,body,article_type,created_at) VALUES (?,?,?,?,?,?,?,?)").run("pending","owner-tennis-legacy","test-author","article","Original title","Original body","community","2026-12-09T00:00:00.000Z");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_news").get().n,0);
  db.exec("UPDATE news_review SET status='approved',decided_at='2026-12-09T01:00:00.000Z' WHERE id='pending'");
  assert.equal(db.prepare("SELECT title FROM game_news WHERE id='article'").get().title,"Original title");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_activity WHERE news_id='article'").get().n,1);
  db.prepare("INSERT INTO news_review(id,game_id,account_id,article_id,title,body,article_type,created_at) VALUES (?,?,?,?,?,?,?,?)").run("revision","owner-tennis-legacy","test-author","article","Edited title","Edited body","community","2026-12-09T02:00:00.000Z");
  assert.equal(db.prepare("SELECT title FROM game_news WHERE id='article'").get().title,"Original title");
  db.exec("UPDATE news_review SET status='approved',decided_at='2026-12-09T03:00:00.000Z' WHERE id='revision'");
  assert.equal(db.prepare("SELECT title FROM game_news WHERE id='article'").get().title,"Edited title");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_news").get().n,1);
  db.exec("INSERT INTO annual_awards(year,category,game_id,title_snapshot,votes,reason,finalized_at) VALUES (2026,'community','owner-tennis-legacy','Synthetic winner',1,'Isolated schema test','2027-01-01'); INSERT INTO award_finalized VALUES (2026,'community','2027-01-01')");
  assert.throws(()=>db.exec("UPDATE annual_awards SET votes=99"));
  assert.throws(()=>db.exec("DELETE FROM annual_awards"));
  assert.throws(()=>db.exec("INSERT INTO annual_awards(year,category,game_id,title_snapshot,votes,reason,finalized_at) VALUES (2026,'community','owner-airlinerra','Other synthetic winner',1,'Isolated schema test','2027-01-01')"));
 }finally{db.close();}
});

test("one-time catalogue reset preserves history and permits subsequent manual listings",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON");
  for(const name of readdirSync(base).filter(n=>n.endsWith(".sql")).sort()){
   if(name.startsWith("0019"))break;
   db.exec(readFileSync(new URL(name,base),"utf8"));
  }
  db.exec(readFileSync(new URL("../imports/nexus-005-authorized-catalogue.sql",import.meta.url),"utf8"));
  db.exec("INSERT INTO game_vote_events(game_id,account_id,vote_day,demo_only) VALUES ('owner-airlinerra','historical','2026-12-01',0)");
  const name="0019_tennis_only_catalogue.sql",reset=readFileSync(new URL(name,base),"utf8");
  assert.equal(reset,readFileSync(new URL(name,production),"utf8"));
  db.exec(reset);
  const visible=()=>db.prepare("SELECT game_id FROM public_game_details WHERE listing_status='published' ORDER BY game_id").all().map(row=>row.game_id);
  assert.deepEqual(visible(),["owner-tennis-legacy"]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM games").get().n,3);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_vote_events").get().n,1);
  const retained=readFileSync(new URL("../imports/current-catalogue.sql",import.meta.url),"utf8");
  db.exec(retained);
  assert.deepEqual(visible(),["owner-tennis-legacy"]);
  db.exec("UPDATE public_game_details SET listing_status='published' WHERE game_id='owner-airlinerra'");
  db.exec(retained);
  assert.deepEqual(visible(),["owner-airlinerra","owner-tennis-legacy"]);
  const fresh=new DatabaseSync(":memory:");
  try{
   fresh.exec("PRAGMA foreign_keys=ON");
   for(const filename of readdirSync(base).filter(n=>n.endsWith(".sql")).sort())fresh.exec(readFileSync(new URL(filename,base),"utf8"));
   fresh.exec(retained);fresh.exec(retained);
   assert.equal(fresh.prepare("SELECT COUNT(*) AS n FROM games").get().n,1);
  }finally{fresh.close();}
 }finally{db.close();}
});


test("outbound click aggregation deduplicates per game/browser/day without modifying votes",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON");
  for(const name of readdirSync(base).filter(n=>n.endsWith(".sql")).sort()){
   if(name.startsWith("0020"))break;
   db.exec(readFileSync(new URL(name,base),"utf8"));
  }
  db.exec(readFileSync(new URL("../imports/nexus-005-authorized-catalogue.sql",import.meta.url),"utf8"));
  const file="0020_monitoring_clicks.sql",migration=readFileSync(new URL(file,base),"utf8");
  assert.equal(migration,readFileSync(new URL(file,production),"utf8"));
  db.exec(migration);
  const insert=db.prepare("INSERT OR IGNORE INTO outbound_click_keys(game_id,click_day,browser_key) VALUES (?,?,?)"),day="2026-12-09",game="owner-tennis-legacy";
  const first="a".repeat(64),second="b".repeat(64);
  assert.equal(insert.run(game,day,first).changes,1);
  assert.equal(insert.run(game,day,first).changes,0);
  assert.equal(insert.run(game,day,second).changes,1);
  assert.equal(insert.run(game,"2026-12-10",first).changes,1);
  assert.equal(insert.run("owner-airlinerra",day,first).changes,1);
  const count=()=>db.prepare("SELECT clicks FROM outbound_click_daily WHERE game_id=? AND click_day=?").get(game,day).clicks;
  assert.equal(count(),2);
  db.exec("DELETE FROM outbound_click_keys WHERE click_day='2026-12-09'");
  assert.equal(count(),2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_vote_events").get().n,0);
 }finally{db.close();}
});


test("daily platform points start at zero, persist zero awards, and never modify votes",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON");
  for(const name of readdirSync(base).filter(n=>n.endsWith(".sql")).sort())db.exec(readFileSync(new URL(name,base),"utf8"));
  const file="0021_platform_points.sql";
  assert.equal(readFileSync(new URL(file,base),"utf8"),readFileSync(new URL(file,production),"utf8"));
  db.exec(readFileSync(new URL("../imports/nexus-005-authorized-catalogue.sql",import.meta.url),"utf8"));
  const add=(id,status,listing,published)=>{db.prepare("INSERT INTO games(id,slug,title) VALUES(?,?,?)").run(id,id,id);db.prepare("INSERT INTO public_game_details(game_id,description,development_status,listing_status,published_at) VALUES(?,?,?,?,?)").run(id,"Synthetic fixture",status,listing,published);};
  add("point-old","Released","published","2026-12-01T10:00:00Z");
  add("point-new","Released","published","2026-12-10T00:00:00Z");
  add("point-upcoming","Coming Soon","published","2026-12-01T10:00:00Z");
  add("point-suspended","Released","suspended","2026-12-01T10:00:00Z");
  const count=()=>db.prepare("SELECT COUNT(*) AS n FROM platform_point_daily").get().n;
  assert.equal(count(),0);
  db.exec("INSERT INTO game_vote_events(game_id,account_id,vote_day,demo_only) VALUES ('owner-tennis-legacy','point-test-ballot','2026-12-09',0)");
  const votesBefore=db.prepare("SELECT * FROM game_vote_totals ORDER BY game_id,demo_only").all();
  const run=db.prepare("INSERT INTO platform_point_runs(award_day) VALUES (?) ON CONFLICT(award_day) DO NOTHING");
  const rows=()=>db.prepare("SELECT game_id,award_day,points FROM platform_point_daily ORDER BY award_day,game_id").all();
  run.run("2026-12-10");
  assert.deepEqual(rows().map(r=>r.game_id),["owner-tennis-legacy","point-old"]);
  const first=rows();
  run.run("2026-12-10");assert.deepEqual(rows(),first);
  run.run("2026-12-11");
  assert.deepEqual(rows().filter(r=>r.award_day==="2026-12-11").map(r=>r.game_id),["owner-tennis-legacy","point-new","point-old"]);
  for(const r of rows())assert.ok(Number.isInteger(r.points)&&r.points>=0&&r.points<=4);
  // A zero-point day is a recorded award and cannot be rerolled.
  db.prepare("UPDATE platform_point_daily SET points=0 WHERE game_id='point-old' AND award_day='2026-12-10'").run();
  const zero=rows();run.run("2026-12-10");assert.deepEqual(rows(),zero);
  assert.throws(()=>db.exec("UPDATE platform_point_daily SET points=5"));
  assert.throws(()=>db.exec("UPDATE platform_point_daily SET points=-1"));
  assert.deepEqual(db.prepare("SELECT * FROM game_vote_totals ORDER BY game_id,demo_only").all(),votesBefore);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_vote_events").get().n,1);
 }finally{db.close();}
});

test("profile community migration records real changes and returns five latest approved reviews",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON");
  for(const name of readdirSync(base).filter(n=>n.endsWith(".sql")).sort())db.exec(readFileSync(new URL(name,base),"utf8"));
  const file="0022_profile_community.sql";
  assert.equal(readFileSync(new URL(file,base),"utf8"),readFileSync(new URL(file,production),"utf8"));
  db.exec("INSERT INTO games(id,slug,title) VALUES ('test-review-game','test-review-game','Review game'); INSERT INTO public_game_details(game_id,description,development_status,listing_status,published_at) VALUES ('test-review-game','Original','Coming Soon','published','2026-01-01')");
  const count=()=>db.prepare("SELECT COUNT(*) AS n FROM game_activity WHERE game_id='test-review-game'").get().n;
  assert.equal(count(),0);
  db.exec("UPDATE public_game_details SET description=description WHERE game_id='test-review-game'");assert.equal(count(),0);
  db.exec("UPDATE public_game_details SET development_status='Released' WHERE game_id='test-review-game'");assert.equal(count(),1);
  assert.equal(db.prepare("SELECT kind FROM game_activity WHERE game_id='test-review-game'").get().kind,"release");
  db.exec("UPDATE public_game_details SET description='New description' WHERE game_id='test-review-game'");assert.equal(count(),2);
  const account=db.prepare("INSERT INTO accounts(id,email,display_name,role,password_salt,password_hash,password_iterations,email_verified_at,username) VALUES (?,?,?,?,?,?,?,?,?)");
  const review=db.prepare("INSERT INTO player_reviews(id,game_id,account_id,body,status,updated_at,published_at) VALUES (?,'test-review-game',?,?,?,?,?)");
  for(let i=1;i<=7;i++){const id="reviewer-"+i,day="2026-12-0"+i+"T00:00:00.000Z";account.run(id,id+"@example.com",id,"player","a".repeat(32),"b".repeat(64),600000,day,id);review.run(id,id,"Review "+i,i===7?"pending":"approved",day,i===7?null:day);}
  const rows=db.prepare("SELECT r.body FROM player_reviews r JOIN accounts a ON a.id=r.account_id WHERE r.game_id=? AND r.status='approved' AND a.disabled_at IS NULL ORDER BY r.published_at DESC,r.id DESC LIMIT 5").all("test-review-game");
  assert.deepEqual(rows.map(r=>r.body),["Review 6","Review 5","Review 4","Review 3","Review 2"]);
  assert.throws(()=>review.run("duplicate","reviewer-1","Second review","pending","2026-12-08",null));
  assert.throws(()=>db.exec("UPDATE player_reviews SET body='' WHERE id='reviewer-1'"));
 }finally{db.close();}
});

test("listing date corrections retain original timestamps and audit prior dates",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON");
  for(const name of readdirSync(base).filter(n=>n.endsWith(".sql")).sort())db.exec(readFileSync(new URL(name,base),"utf8"));
  const file="0024_listing_date_corrections.sql";
  assert.equal(readFileSync(new URL(file,base),"utf8"),readFileSync(new URL(file,production),"utf8"));
  db.exec("INSERT INTO games(id,slug,title) VALUES ('date-fixture','date-fixture','Date fixture'); INSERT INTO public_game_details(game_id,description,development_status,listing_status,published_at) VALUES ('date-fixture','Fixture','Released','published','2026-12-09T12:00:00Z')");
  const insert=db.prepare("INSERT INTO listing_date_corrections(game_id,previous_date,corrected_date,reason) VALUES ('date-fixture',?,?,?)");
  assert.throws(()=>insert.run("2026-12-09","2026-11-31","Invalid date"));
  assert.throws(()=>insert.run("2026-12-09","2026-11-20"," "));
  insert.run("2026-12-09","2026-11-20","Verified correction");
  db.exec("INSERT INTO platform_point_runs(award_day) VALUES ('2026-12-09')");
  assert.equal(db.prepare("SELECT count(*) AS n FROM platform_point_daily WHERE game_id='date-fixture'").get().n,0);
  insert.run("2026-11-20","2026-12-09","Restore original date");
  assert.equal(db.prepare("SELECT corrected_date FROM listing_date_corrections WHERE game_id='date-fixture' ORDER BY id DESC LIMIT 1").get().corrected_date,"2026-12-09");
  assert.equal(db.prepare("SELECT count(*) AS n FROM listing_date_corrections WHERE game_id='date-fixture'").get().n,2);
  assert.equal(db.prepare("SELECT published_at FROM public_game_details WHERE game_id='date-fixture'").get().published_at,"2026-12-09T12:00:00Z");
 }finally{db.close();}
});

test("private profiles and unique Google identities use existing account IDs",()=>{
 const db=new DatabaseSync(":memory:");try{db.exec("PRAGMA foreign_keys=ON");for(const name of readdirSync(base).filter(n=>n.endsWith(".sql")).sort())db.exec(readFileSync(new URL(name,base),"utf8"));
 for(const file of ["0025_account_profiles.sql","0026_google_auth.sql"])assert.equal(readFileSync(new URL(file,base),"utf8"),readFileSync(new URL(file,production),"utf8"));
 const insert=db.prepare("INSERT INTO accounts(id,email,display_name,role,password_salt,password_hash,password_iterations,email_verified_at) VALUES (?,?,?,'developer',?,?,600000,'2026-12-09')");insert.run("g1","g1@gmail.com","Test","a".repeat(32),"b".repeat(64));insert.run("g2","g2@gmail.com","Test2","c".repeat(32),"d".repeat(64));
 db.exec("INSERT INTO account_profiles(account_id,bio) VALUES ('g1','Private'); INSERT INTO google_identities(subject,account_id) VALUES ('google-subject','g1')");
 assert.throws(()=>db.exec("INSERT INTO google_identities(subject,account_id) VALUES ('google-subject','g2')"));assert.throws(()=>db.exec("INSERT INTO google_identities(subject,account_id) VALUES ('different','g1')"));
 db.exec("DELETE FROM accounts WHERE id='g1'");assert.equal(db.prepare("SELECT count(*) AS n FROM account_profiles").get().n,0);assert.equal(db.prepare("SELECT count(*) AS n FROM google_identities").get().n,0);
 }finally{db.close();}
});
