import assert from "node:assert/strict";
import { test } from "node:test";
import { localWorker } from "./support/local-worker.mjs";

test("local Worker and D1 pilot without Cloudflare credentials", async (t) => {
  const { migrate, startWorker, withDatabase } = await localWorker(t);

  await t.test("apply the versioned migration and reapply idempotently", async () => {
    assert.match(migrate(), /0001_local_pilot\.sql/);
    await withDatabase(async (db) => {
      const row = await db.prepare("SELECT name FROM d1_migrations").first();
      assert.equal(row.name, "0001_local_pilot.sql");
    });
    assert.match(migrate(), /no migrations to apply/i);
  });

  const gameId = "fixture-orbit-garden";
  const gameSlug = "orbit-garden";
  const gameTitle = "Orbit's Garden";
  const categoryId = "fixture-puzzle";
  const markerId = "restart-check";
  const markerValue = "starlight archive";

  await t.test("parameterized CRUD, unique constraints and foreign keys", async () => {
    await withDatabase(async (db) => {
      const insert = db.prepare("INSERT INTO games (id, slug, title) VALUES (?, ?, ?)");
      const readTitle = () => db.prepare("SELECT title FROM games WHERE id = ?").bind(gameId).first("title");
      assert.equal((await insert.bind(gameId, gameSlug, gameTitle).run()).meta.changes, 1);
      assert.equal(await readTitle(), gameTitle);
      assert.equal((await db.prepare("UPDATE games SET title = ? WHERE id = ?")
        .bind("Orbit's Garden II", gameId).run()).meta.changes, 1);
      assert.equal(await readTitle(), "Orbit's Garden II");

      await assert.rejects(insert.bind("fixture-duplicate", gameSlug, "Duplicate").run(), /UNIQUE constraint failed/i);
      await db.prepare("INSERT INTO categories (id, slug, name) VALUES (?, ?, ?)")
        .bind(categoryId, "fixture-puzzle", "Fixture Puzzle").run();
      const relate = db.prepare("INSERT INTO game_categories (game_id, category_id) VALUES (?, ?)");
      await assert.rejects(relate.bind("fixture-missing", categoryId).run(), /FOREIGN KEY constraint failed/i);
      await assert.rejects(relate.bind(gameId, "fixture-missing").run(), /FOREIGN KEY constraint failed/i);
      await relate.bind(gameId, categoryId).run();
      await assert.rejects(relate.bind(gameId, categoryId).run(), /UNIQUE constraint failed/i);

      const deletion = await db.prepare("DELETE FROM games WHERE id = ?").bind(gameId).run();
      assert.equal(deletion.meta.changes, 2); // The game and its cascaded junction row.
      assert.equal(await readTitle(), null);
      assert.equal(await db.prepare("SELECT game_id FROM game_categories WHERE game_id = ?")
        .bind(gameId).first(), null);

      await db.prepare("INSERT INTO infrastructure_test_records (id, value) VALUES (?, ?)")
        .bind(markerId, markerValue).run();
    });
  });

  await t.test("homepage, static asset and D1-backed health respond over loopback", async () => {
    const worker = await startWorker();
    try {
      const origin = "http://127.0.0.1:" + worker.port;
      const home = await fetch(origin + "/");
      assert.equal(home.status, 200);
      assert.match(home.headers.get("content-type"), /text\/html/);
      assert.match(await home.text(), /<title>BrowserGameRadar<\/title>/);
      const css = await fetch(origin + "/styles.css");
      assert.equal(css.status, 200);
      assert.match(css.headers.get("content-type"), /text\/css/);
      const health = await fetch(origin + "/health");
      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { status: "ok" });
      assert.equal((await fetch(origin + "/health", { method: "POST" })).status, 405);
      assert.equal((await fetch(origin + "/__db_test")).status, 404);
    } finally {
      await worker.stop();
    }
  });

  await t.test("restart Wrangler with the same state and recover the original marker", async (restartTest) => {
    const restarted = await startWorker();
    try {
      const health = await fetch("http://127.0.0.1:" + restarted.port + "/health");
      assert.equal(health.status, 200);
    } finally {
      await restarted.stop();
    }

    await withDatabase(async (db) => {
      const value = await db.prepare("SELECT value FROM infrastructure_test_records WHERE id = ?")
        .bind(markerId).first("value");
      assert.equal(value, markerValue);
      restartTest.diagnostic("Recovered the exact marker after two Wrangler sessions and a new D1 client.");
    });
  });
});
