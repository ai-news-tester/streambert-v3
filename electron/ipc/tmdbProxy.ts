import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { request as httpsRequest } from "node:https";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { ipcMain } from "electron";

// ── TMDB API localhost proxy with CloudFront edge pinning ─────────────────────
// Fallback for networks where the DNS-provided api.themoviedb.org edge is
// unreachable (observed: ISP↔CloudFront routing hole). CloudFront serves every
// distro from every edge, so we pin the connection to a healthy edge IP
// discovered from another CloudFront distro, keeping SNI/Host = api.themoviedb.org.

const UPSTREAM_HOST = "api.themoviedb.org";
const EDGE_DISCOVERY_HOST = "d1.awsstatic.com"; // AWS's own CloudFront distro
const PREFERRED_PORT = 47293;

let pinnedEdges: string[] = [];
let edgeDiscoveredAt = 0;
let proxyPort: number | null = null;

const EDGE_TTL = 10 * 60 * 1000; // re-discover edges every 10 min

function discoverEdges(): Promise<string[]> {
  return new Promise((resolve) => {
    dnsLookup(EDGE_DISCOVERY_HOST, { all: true }, (err, addresses) => {
      if (err || !Array.isArray(addresses)) return resolve([]);
      const all = (addresses as LookupAddress[]).map((a) => a.address);
      // IPv4 first: IPv6 paths are frequently broken on user networks, and a
      // dead edge is exactly what this proxy exists to work around.
      const v4 = all.filter((a) => !a.includes(":"));
      const v6 = all.filter((a) => a.includes(":"));
      resolve([...v4, ...v6]);
    });
  });
}

async function getEdge(): Promise<string | null> {
  const now = Date.now();
  if (pinnedEdges.length && now - edgeDiscoveredAt < EDGE_TTL) return pinnedEdges[0];
  pinnedEdges = await discoverEdges();
  edgeDiscoveredAt = now;
  return pinnedEdges[0] ?? null;
}

function dropEdge() {
  // rotate to the next candidate; re-discover when exhausted
  pinnedEdges.shift();
  if (!pinnedEdges.length) edgeDiscoveredAt = 0;
}

function proxy(req: IncomingMessage, res: ServerResponse) {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, accept",
  };
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    res.end();
    return;
  }
  if (!req.url?.startsWith("/3/")) {
    res.writeHead(404, { ...cors, "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "only /3/* is proxied" }));
    return;
  }

  const headers = { ...req.headers };
  // Allowlist what we forward: no cookies, no arbitrary client headers.
  const forwarded: Record<string, string | string[] | undefined> = {};
  for (const h of ["authorization", "accept", "content-type", "accept-language", "user-agent"]) {
    if (headers[h] !== undefined) forwarded[h] = headers[h];
  }
  delete forwarded.host;
  delete forwarded.connection;
  delete forwarded["accept-encoding"];

  void (async () => {
    const edge = await getEdge();
    const lookupOverride = edge
      ? (
          _host: string,
          opts: { all?: boolean },
          cb: (err: NodeJS.ErrnoException | null, address: string | { address: string; family: number }[], family?: number) => void,
        ) => {
          const family = edge.includes(":") ? 6 : 4;
          if (opts?.all) cb(null, [{ address: edge, family }]);
          else cb(null, edge, family);
        }
      : undefined;

    const up = httpsRequest(
      {
        hostname: UPSTREAM_HOST,
        path: req.url,
        method: req.method,
        headers: forwarded,
        servername: UPSTREAM_HOST,
        ...(lookupOverride ? { lookup: lookupOverride as never } : {}),
        timeout: 15000,
      },
      (upRes) => {
        const out: Record<string, string | number> = { ...cors };
        for (const h of ["content-type", "cache-control"]) {
          const v = upRes.headers[h];
          if (v) out[h] = Array.isArray(v) ? v.join(", ") : v;
        }
        res.writeHead(upRes.statusCode ?? 502, out);
        upRes.pipe(res);
      },
    );

    up.on("timeout", () => up.destroy(new Error("upstream timeout")));
    // A renderer abort mid-stream must not crash the process, and the
    // upstream request should stop downloading.
    req.on("error", () => up.destroy());
    res.on("close", () => up.destroy());
    up.on("error", (e) => {
      // Only rotate the edge when the failure happened before any response
      // data (i.e. connect/TLS-phase); later errors are not the edge's fault.
      if (!res.headersSent) dropEdge();
      if (!res.headersSent) {
        res.writeHead(502, { ...cors, "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: `upstream failed: ${e.message}` }));
      } else {
        // Body already streaming — just terminate it cleanly.
        res.end();
      }
    });
    req.pipe(up);
  })();
}

export function startTmdbProxy(): Promise<number | null> {
  return new Promise((resolve) => {
    const server = createServer(proxy);
    server.on("error", () => {
      // preferred port busy → let the OS pick
      server.close();
      const s2 = createServer(proxy);
      s2.on("error", () => resolve(null)); // even the random port failed
      s2.listen(0, "127.0.0.1", () => {
        proxyPort = (s2.address() as { port: number }).port;
        resolve(proxyPort);
      });
    });
    server.listen(PREFERRED_PORT, "127.0.0.1", () => {
      proxyPort = PREFERRED_PORT;
      resolve(proxyPort);
    });
  });
}

export function registerTmdbProxyIpc() {
  // Cache the promise so early renderer queries wait for the bind instead of
  // getting null and losing the fallback for the whole session.
  const started = startTmdbProxy();
  ipcMain.handle("tmdb:proxyPort", () => started);
}
