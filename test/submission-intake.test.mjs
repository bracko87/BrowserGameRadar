import assert from "node:assert/strict";
import { test } from "node:test";
import { localWorker } from "./support/local-worker.mjs";

test("isolated guest submission intake", { timeout: 90000 }, async t => {
  const pilot = await localWorker(t);
  assert.match(pilot.migrate(), /0006_submission_intake/);
  const fields = new URLSearchParams({
    title: "Synthetic <game>", developer: "Synthetic studio", email: "tester@example.invalid",
    short_description: "Local test only", platform: "Windows PC", genre: "Management",
    status: "Coming Soon", release_period: "Q2 2027", official_url: "https://example.invalid",
    screenshot_1: "https://example.invalid/screen.png", permission: "yes",
  });
  const closed = await pilot.startWorker(true);
  try { assert.equal((await closed.fetch("/submit",{method:"POST",body:fields})).status,405); }
  finally { await closed.stop(); }
  const worker = await pilot.startWorker(true,true);
  try {
    const origin = "http://127.0.0.1:" + worker.port;
    const post = (body, source=origin) => fetch(origin+"/submit",{method:"POST",headers:{origin:source},body});
    const submissionHtml=await (await fetch(origin+"/submit")).text();
    assert.match(submissionHtml,/Local test submission/);
    assert.equal((submissionHtml.match(/Max\. 1 MB/g)||[]).length,5);
    assert.doesNotMatch(submissionHtml,/automatically compressed in your browser when needed/);
    assert.doesNotMatch(submissionHtml,/Max\. 5 MB/);
    assert.equal((await post(fields,"https://other.invalid")).status,403);
    const bad = new URLSearchParams(fields); bad.set("official_url","javascript:alert(1)");
    assert.equal((await post(bad)).status,400);
    const real = new URLSearchParams(fields); real.set("email","tester@example.com");
    assert.equal((await post(real)).status,400);
    const noPermission = new URLSearchParams(fields); noPermission.delete("permission");
    assert.equal((await post(noPermission)).status,400);
    const oversized = new URLSearchParams(fields); oversized.set("description","x".repeat(25000));
    assert.equal((await post(oversized)).status,400);
    const tooLong = new URLSearchParams(fields); tooLong.set("short_description","x".repeat(301));
    const textError = await post(tooLong);
    assert.equal(textError.status,400);
    assert.match(await textError.text(), /Short description contains 301 characters. Maximum: 300/);
    const largeImage = new FormData();
    for(const [k,v] of fields) largeImage.append(k,v);
    largeImage.append("upload_cover", new Blob([new Uint8Array(524289)],{type:"image/png"}),"large.png");
    const imageError=await post(largeImage);
    assert.equal(imageError.status,400);
    assert.match(await imageError.text(), /Cover image exceeds 512 KiB/);
    assert.equal((await post(fields)).status,201);
    assert.equal((await post(fields)).status,409);
    const directory = await (await fetch(origin+"/games")).text();
    assert.doesNotMatch(directory,/Synthetic|tester@example/);
    assert.equal((await fetch(origin+"/game-submissions")).status,404);
  } finally { await worker.stop(); }
  await pilot.withDatabase(async db => {
    const row = await db.prepare("SELECT * FROM game_submissions").first();
    assert.equal(row.status,"pending_email");
    assert.equal(row.email_verified_at,null);
    assert.equal(row.contact_email,"tester@example.invalid");
    assert.equal(JSON.parse(row.details_json).platforms[0],"Windows PC");
    assert.equal((await db.prepare("SELECT count(*) AS total FROM games").first()).total,0);
    assert.equal((await db.prepare("SELECT count(*) AS total FROM game_submissions").first()).total,1);
    await assert.rejects(db.prepare("UPDATE game_submissions SET status='pending_review'").run(),/CHECK constraint/i);
  });
});
