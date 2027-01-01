// Streambert TMDB API proxy — zero-dependency passthrough.
// Forwards /3/* to https://api.themoviedb.org/3/* with auth headers intact.
// Only exists as a fallback for networks where TMDB's CloudFront edge is
// unreachable. Not an open relay: everything is pinned to api.themoviedb.org.

const http = require("node:http");
const https = require("node:https");

const UPSTREAM = "api.themoviedb.org";
const PORT = process.env.PORT || 8080;

// tiny per-IP rate limit: 120 req/min
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const entry = hits.get(ip) ?? { count: 0, reset: now + 60000 };
  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + 60000;
  }
  entry.count++;
  hits.set(ip, entry);
  if (hits.size > 5000) hits.clear();
  return entry.count > 120;
}

const server = http.createServer((req, res) => {
  const ip = req.socket.remoteAddress ?? "?";
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, accept",
  };

  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    res.end();
    return;
  }

  if (rateLimited(ip)) {
    res.writeHead(429, { ...cors, "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "rate limited" }));
    return;
  }

  if (!req.url?.startsWith("/3/")) {
    res.writeHead(404, { ...cors, "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "only /3/* is proxied" }));
    return;
  }

  const headers = { ...req.headers };
  delete headers.host;
  delete headers.connection;
  delete headers["accept-encoding"]; // keep responses plain, we stream as-is

  const upstreamReq = https.request(
    { hostname: UPSTREAM, path: req.url, method: req.method, headers },
    (upstreamRes) => {
      const out = { ...cors };
      for (const h of ["content-type", "cache-control"]) {
        const v = upstreamRes.headers[h];
        if (v) out[h] = v;
      }
      res.writeHead(upstreamRes.statusCode ?? 502, out);
      upstreamRes.pipe(res);
    },
  );

  upstreamReq.on("error", (e) => {
    if (!res.headersSent) {
      res.writeHead(502, { ...cors, "Content-Type": "application/json" });
    }
    res.end(JSON.stringify({ error: `upstream failed: ${e.message}` }));
  });

  req.pipe(upstreamReq);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`tmdb proxy listening on :${PORT}`);
});
