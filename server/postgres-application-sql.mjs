// Reviewed SQLite compatibility rules for shared application queries.
// Only SQL templates are processed, never bound values. Keep this allowlist narrow.
const today="to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD')";
const utc="(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')";
export function postgresApplicationSql(sql){
 if(typeof sql!=="string")throw new TypeError("SQL must be text");
 let q=sql;
 // Public rankings include guest ballots; verified-account award queries stay unchanged.
 q=q.replaceAll('FROM game_vote_totals WHERE demo_only=', 'FROM bgr_public_vote_totals WHERE demo_only=').replaceAll('FROM game_vote_totals v WHERE v.demo_only=', 'FROM bgr_public_vote_totals v WHERE v.demo_only=').replaceAll('FROM game_vote_events WHERE demo_only=', 'FROM bgr_public_vote_events WHERE demo_only=').replaceAll('FROM game_vote_events WHERE vote_day=dates.day AND demo_only=', 'FROM bgr_public_vote_events WHERE vote_day=dates.day AND demo_only=').replaceAll('FROM game_vote_totals WHERE game_id=', 'FROM bgr_public_vote_totals WHERE game_id=');
 // The news quota starts at Monday 00:00 UTC, as in the original SQLite formula.
 q=q.replaceAll("date('now','-'||((CAST(strftime('%w','now') AS INTEGER)+6)%7)||' days')", "to_char(date_trunc('week',"+utc+"),'YYYY-MM-DD')");
 // Exact existing date-expression shapes; text dates are intentional in the migrated schema.
 q=q.replace(/strftime\('%Y-%m-%dT%H:%M:%fZ',\s*'now'\)/gi,"bgr_utc_now()")
 .replace(/date\('now',\s*'start of (month|year)'\)/gi,(_,unit)=>"to_char(date_trunc('"+unit.toLowerCase()+"',"+utc+"),'YYYY-MM-DD')")
 .replace(/date\('now',\s*'(-[0-9]+) days?'\)/gi,(_,n)=>"to_char("+utc+" + interval '"+n+" days','YYYY-MM-DD')")
 .replace(/date\('now'\)/gi,today)
 .replace(/date\(day,\s*'-1 day'\)/gi,"to_char(CAST(day AS date) - interval '1 day','YYYY-MM-DD')")
 .replace(/date\(\?,\s*'\+30 days'\)/gi,"to_char(CAST(? AS date) + interval '30 days','YYYY-MM-DD')")
 .replace(/CAST\(period AS INTEGER\)/gi,()=>"(CASE WHEN period ~ '^[0-9]{1,18}$' THEN CAST(period AS bigint) ELSE NULL END)")
 .replace(/json_each\(o\.types\)/gi,"jsonb_array_elements_text(CASE WHEN bgr_json_valid(o.types) THEN CASE WHEN jsonb_typeof(o.types::jsonb)='array' THEN o.types::jsonb ELSE '[]'::jsonb END ELSE '[]'::jsonb END)")
 .replace(/json_each\(CASE WHEN json_valid\(d\.media_links_json\) THEN d\.media_links_json ELSE '\{\}' END,'\$\.screenshots'\)/gi,"jsonb_array_elements_text(CASE WHEN bgr_json_valid(d.media_links_json) THEN CASE WHEN jsonb_typeof(d.media_links_json::jsonb->'screenshots')='array' THEN d.media_links_json::jsonb->'screenshots' ELSE '[]'::jsonb END ELSE '[]'::jsonb END)")
 .replace(/\binstr\(/gi,"strpos(")
 .replace(/group_concat\(p\.name,\s*', '\)/gi,"string_agg(p.name,', ' ORDER BY p.name)");
 // D1 permits INSERT OR IGNORE. For the two reviewed visitor/click statements,
 // the corresponding PostgreSQL uniqueness conflict is a harmless no-op.
 if(/^\s*INSERT OR IGNORE INTO (daily_visitors|outbound_click_keys)\b/i.test(q)){
  if(/\bON CONFLICT\b/i.test(q))throw Error("Unexpected duplicate conflict clause");
  q=q.replace(/^(\s*)INSERT OR IGNORE INTO/i,"$1INSERT INTO").replace(/;\s*$/,"")+" ON CONFLICT DO NOTHING";
 }
 // Refuse unreviewed compatibility syntax instead of silently running different logic.
 if(/\b(?:strftime|julianday|datetime|unixepoch|json_each|json_valid|group_concat|randomblob|last_insert_rowid|changes|instr)\s*\(|\bCOLLATE\s+NOCASE\b|\bINSERT\s+OR\s+\w+\b|\bdate\s*\(/i.test(q))throw Error("Unconverted SQLite query");
 return q;
}
