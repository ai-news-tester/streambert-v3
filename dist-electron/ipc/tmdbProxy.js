"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startTmdbProxy = startTmdbProxy;
exports.registerTmdbProxyIpc = registerTmdbProxyIpc;
const node_http_1 = require("node:http");
const node_https_1 = require("node:https");
const node_dns_1 = require("node:dns");
const electron_1 = require("electron");
// ── TMDB API localhost proxy with CloudFront edge pinning ─────────────────────
// Fallback for networks where the DNS-provided api.themoviedb.org edge is
// unreachable (observed: ISP↔CloudFront routing hole). CloudFront serves every
// distro from every edge, so we pin the connection to a healthy edge IP
// discovered from another CloudFront distro, keeping SNI/Host = api.themoviedb.org.
const UPSTREAM_HOST = "api.themoviedb.org";
const EDGE_DISCOVERY_HOST = "d1.awsstatic.com"; // AWS's own CloudFront distro
const PREFERRED_PORT = 47293;
let pinnedEdge = null;
let edgeDiscoveredAt = 0;
let proxyPort = null;
const EDGE_TTL = 10 * 60 * 1000; // re-discover edges every 10 min
function discoverEdges() {
    return new Promise((resolve) => {
        (0, node_dns_1.lookup)(EDGE_DISCOVERY_HOST, { all: true }, (err, addresses) => {
            if (err || !Array.isArray(addresses))
                return resolve([]);
            resolve(addresses.map((a) => a.address));
        });
    });
}
async function getEdge() {
    const now = Date.now();
    if (pinnedEdge && now - edgeDiscoveredAt < EDGE_TTL)
        return pinnedEdge;
    const edges = await discoverEdges();
    pinnedEdge = edges.length ? edges[0] : null;
    edgeDiscoveredAt = now;
    return pinnedEdge;
}
function dropEdge() {
    pinnedEdge = null;
    edgeDiscoveredAt = 0;
}
function proxy(req, res) {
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
    delete headers.host;
    delete headers.connection;
    delete headers["accept-encoding"];
    void (async () => {
        const edge = await getEdge();
        const lookupOverride = edge
            ? (_host, opts, cb) => {
                const family = edge.includes(":") ? 6 : 4;
                if (opts?.all)
                    cb(null, [{ address: edge, family }]);
                else
                    cb(null, edge, family);
            }
            : undefined;
        const up = (0, node_https_1.request)({
            hostname: UPSTREAM_HOST,
            path: req.url,
            method: req.method,
            headers,
            servername: UPSTREAM_HOST,
            ...(lookupOverride ? { lookup: lookupOverride } : {}),
            timeout: 15000,
        }, (upRes) => {
            const out = { ...cors };
            for (const h of ["content-type", "cache-control"]) {
                const v = upRes.headers[h];
                if (v)
                    out[h] = Array.isArray(v) ? v.join(", ") : v;
            }
            res.writeHead(upRes.statusCode ?? 502, out);
            upRes.pipe(res);
        });
        up.on("timeout", () => up.destroy(new Error("upstream timeout")));
        up.on("error", (e) => {
            dropEdge(); // force re-discovery on next request
            if (!res.headersSent) {
                res.writeHead(502, { ...cors, "Content-Type": "application/json" });
            }
            res.end(JSON.stringify({ error: `upstream failed: ${e.message}` }));
        });
        req.pipe(up);
    })();
}
function startTmdbProxy() {
    return new Promise((resolve) => {
        const server = (0, node_http_1.createServer)(proxy);
        server.on("error", () => {
            // preferred port busy → let the OS pick
            const s2 = (0, node_http_1.createServer)(proxy);
            s2.listen(0, "127.0.0.1", () => {
                proxyPort = s2.address().port;
                resolve(proxyPort);
            });
        });
        server.listen(PREFERRED_PORT, "127.0.0.1", () => {
            proxyPort = PREFERRED_PORT;
            resolve(proxyPort);
        });
    });
}
function registerTmdbProxyIpc() {
    electron_1.ipcMain.handle("tmdb:proxyPort", () => proxyPort);
    void startTmdbProxy();
}
