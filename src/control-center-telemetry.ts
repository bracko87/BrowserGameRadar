import { adminTaskSql, focusedAdminLink } from "./admin-overview";

const kinds = ["submissions", "news", "reviews", "promotion", "ads", "payments", "email"] as const;
const modules = ["game-submissions", "news-submissions", "player-reviews", "partnership-requests", "advertising-requests", "advertising-requests", "game-submissions"] as const;
type Task = { kind: string; id: string; title: string; received: string };

// Read only. No contact addresses, message bodies or credentials leave the source.
export async function buildControlCenterSnapshots(db: D1Database, managed: boolean) {
  const activeKinds = kinds.filter(k => managed || k !== "payments");
  const queries = adminTaskSql(managed);
  const groups = new Map<string, { requests: object[]; total: number }>();
  for (const key of modules) groups.set(key, { requests: [], total: 0 });
  for (let i = 0; i < queries.length; i++) {
    const kind = activeKinds[i];
    const group = groups.get(modules[kinds.indexOf(kind)])!;
    const sql = queries[i];
    const count = await db.prepare("SELECT COUNT(*) AS n FROM (" + sql + ") AS tasks").first<{n:number}>();
    const total = Number(count?.n ?? 0);
    group.total += total;
    const rows = await db.prepare("SELECT kind,id,title,received FROM (" + sql + ") AS tasks ORDER BY received DESC,id LIMIT 100").all<Task>();
    for (const row of rows.results) {
      group.requests.push({ id: kind + ":" + row.id, title: row.title, status: "pending", created_at: row.received, kind, url: "https://www.browsergameradar.com" + focusedAdminLink(kind,row.id) });
    }
  }
  return Array.from(groups, ([moduleKey, payload]) => ({
    moduleKey, status: "healthy", payload: { ...payload, truncated: payload.total > payload.requests.length }
  }));
}
