const homepage = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>BrowserGameRadar</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <header>BrowserGameRadar</header>
  <main>
    <h1>Discover browser games</h1>
    <p>BrowserGameRadar is in development. The directory will link to games on their official websites.</p>
  </main>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== "/" && pathname !== "/health") {
      return new Response("Not found", { status: 404 });
    }

    if (request.method !== "GET") {
      return new Response("Method not allowed", {
        status: 405,
        headers: { Allow: "GET" },
      });
    }

    if (pathname === "/") {
      return new Response(homepage, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    try {
      await env.DB.prepare("SELECT id FROM games LIMIT 0").run();
      return Response.json({ status: "ok" }, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch {
      return Response.json({ status: "unavailable" }, {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
  },
} satisfies ExportedHandler<Env>;
