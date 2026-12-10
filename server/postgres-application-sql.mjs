// Reviewed SQLite compatibility rules for shared application queries.
// Only SQL templates are processed, never bound values. Keep this allowlist narrow.
const today="to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','YYYY-MM-DD')";
const utc="(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')";
export function postgresApplicationSql(sql){
 if(typeof sql!=="string")throw new TypeError("SQL must be text");
 let q=sql;
 // Exact existing date-expression shapes; text dates are intentional in the migrated schema.
 q=q.replace(/strftime\('%Y-%m-%dT%H:%M:%fZ',\s*'now'\)/gi,"bgr_utc_now()")
 .replace(/date\('now',\s*'start of (month|year)'\)/gi,(_,unit)=>"to_char(date_trunc('"+unit.toLowerCase()+"',"+utc+"),'YYYY-MM-DD')")
 .replace(/date\('now',\s*'(-[0-9]+) days?'\)/gi,(_,n)=>"to_char("+utc+" + interval '"+n+" days','YYYY-MM-DD')")
 .replace(/date\('now'\)/gi,today)
 .replace(/\binstr\(/gi,"strpos(");
 // D1 permits INSERT OR IGNORE. For the two reviewed visitor/click statements,
 // the corresponding PostgreSQL uniqueness conflict is a harmless no-op.
 if(/^\s*INSERT OR IGNORE INTO (daily_visitors|outbound_click_keys)\b/i.test(q)){
  if(/\bON CONFLICT\b/i.test(q))throw Error("Unexpected duplicate conflict clause");
  q=q.replace(/^(\s*)INSERT OR IGNORE INTO/i,"$1INSERT INTO").replace(/;\s*$/,"")+" ON CONFLICT DO NOTHING";
 }
 // Refuse unreviewed compatibility syntax instead of silently running different logic.
 if(/\b(?:strftime|julianday|datetime|unixepoch|json_each|json_valid|randomblob|last_insert_rowid|changes|instr)\s*\(|\bCOLLATE\s+NOCASE\b|\bINSERT\s+OR\s+\w+\b|\bdate\s*\(/i.test(q))throw Error("Unconverted SQLite query");
 return q;
}
