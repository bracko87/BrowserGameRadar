// Real pg-driver smoke test: no persistent DDL, no writes to imported tables.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {connectionFromClipboard} from "./neon-import-d1.mjs";
import {createPostgresDatabase} from "../server/postgres-d1.mjs";
const require=createRequire(resolve(".wrangler/neon-import/package.json"));
const {Pool}=require("pg");
let pool;
try {
 const config=await connectionFromClipboard();
 pool=new Pool({...config,max:1,idleTimeoutMillis:10000,statement_timeout:20000});
 const db=createPostgresDatabase(pool);
 const count=await db.prepare("SELECT count(*) AS n FROM games").first("n");
 assert.equal(typeof count,"number");assert.ok(count>0);
 console.log("PASS: real catalogue count ("+count+" games)");
 const bound=await db.prepare("SELECT ?1::text AS label, ?1::text AS repeated, ?2::bigint AS n").bind("O'Reilly ?",42).first();
 assert.deepEqual(bound,{label:"O'Reilly ?",repeated:"O'Reilly ?",n:42});
 console.log("PASS: repeated bound parameters, literal text and bigint");
 const name="bgr_adapter_smoke_"+process.pid;
 assert.match(name,/^[a-z0-9_]+$/);
 const rows=await db.batch([
  db.prepare("CREATE TEMP TABLE "+name+"(id bigint PRIMARY KEY, payload bytea NOT NULL) ON COMMIT DROP"),
  db.prepare("INSERT INTO "+name+"(id,payload) VALUES (?,?)").bind(1,new Uint8Array([0,255,42])),
  db.prepare("INSERT INTO "+name+"(id,payload) VALUES (?,?) ON CONFLICT DO NOTHING").bind(1,new Uint8Array([7])),
  db.prepare("SELECT id,payload FROM "+name+" WHERE id=?").bind(1)
 ]);
 assert.equal(rows[1].meta.changes,1);assert.equal(rows[2].meta.changes,0);
 assert.deepEqual(rows[3].results,[{id:1,payload:[0,255,42]}]);
 console.log("PASS: actual atomic batch, bytea, duplicate insert row count");
 assert.equal(await db.prepare("SELECT to_regclass(?)::text AS relation").bind("pg_temp."+name).first("relation"),null);
 console.log("PASS: temporary table removed on commit");
 await assert.rejects(db.batch([
  db.prepare("CREATE TEMP TABLE "+name+"(id bigint PRIMARY KEY) ON COMMIT DROP"),
  db.prepare("INSERT INTO "+name+" VALUES (1)"),
  db.prepare("INSERT INTO "+name+" VALUES (1)")
 ]),e=>e.code==="23505");
 assert.equal(await db.prepare("SELECT to_regclass(?)::text AS relation").bind("pg_temp."+name).first("relation"),null);
 console.log("PASS: actual constraint violation rolls back entire batch");
 assert.equal(await db.prepare("SELECT 1 AS n").first("n"),1);
 console.log("PASS: connection remains usable after rollback");
 console.log("ADAPTER SMOKE PASS – development only; no application records changed.");
} catch(error) {
 // Do not print connection strings, SQL parameters, rows, or raw provider errors.
 console.error("ADAPTER SMOKE FAILED ("+String(error.code??error.name??"error").replace(/[^a-zA-Z0-9_-]/g,"")+")");
 process.exitCode=1;
} finally {if(pool)await pool.end();}
