import { BrowserWindow, ipcMain, session } from "electron";
import type { Session } from "electron";

// ── Network layer: ad-block, clean UA, transparent intercepts ─────────────────
// Ported from Electron v2's siteTweaks.js + blockStats.js concepts, rebuilt
// with typed Electron APIs on the default session.

// Hosters that need request header surgery to load at all.
const INTERCEPT_DOMAINS = ["vsembed.su", "devideosrc.co", "frembed.uno", "on.kinohub.vip"];

// Clean Chromium UA: no Electron/x.y.z and no app tokens.
const CLEAN_UA = `Mozilla/5.0 (${process.platform === "win32" ? "Windows NT 10.0; Win64; x64" : process.platform === "darwin" ? "Macintosh; Intel Mac OS X 10_15_7" : "X11; Linux x86_64"}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome}.0.0.0 Safari/537.36`;

// ── Ad-block: EasyList-derived hostname rules, matched by URL ─────────────────
// v3 approach: compiled hostname/keyword matcher (no external deps). We cover
// the dominant ad/tracker domains seen inside hoster embeds. A full EasyList
// engine lands with the downloads phase; behaviour (block + count) is the same.

const BLOCKED_DOMAIN_SUFFIXES = [
  "doubleclick.net",
  "googlesyndication.com",
  "googleadservices.com",
  "google-analytics.com",
  "googletagmanager.com",
  "googletagservices.com",
  "adservice.google.com",
  "adnxs.com",
  "adsrvr.org",
  "amazon-adsystem.com",
  "criteo.com",
  "criteo.net",
  "outbrain.com",
  "taboola.com",
  "scorecardresearch.com",
  "quantserve.com",
  "hotjar.com",
  "mixpanel.com",
  "segment.io",
  "amplitude.com",
  "chartbeat.com",
  "newrelic.com",
  "nr-data.net",
  "sentry-cdn.com", // error reporting w/ PII concerns inside embeds
  "popads.net",
  "popcash.net",
  "propellerads.com",
  "propellerclick.com",
  "adcash.com",
  "exoclick.com",
  "exosrv.com",
  "juicyads.com",
  "trafficjunky.net",
  "hilltopads.net",
  "clickaine.com",
  "adsterra.com",
  "monetag.com",
  "clickadu.com",
  "ad-maven.com",
  "onclickalgo.com",
  "onclckpro.com",
  "onclickperformance.com",
  "propu.sh",
  "poptm.com",
  "adplexity.com",
  "zroiw2.com",
  "rtb123.com",
  // major RTB/exchange networks common on streaming embeds
  "adsco.re",
  "smartadserver.com",
  "pubmatic.com",
  "rubiconproject.com",
  "openx.net",
  "indexww.com",
  "casalemedia.com",
  "33across.com",
  "bidswitch.net",
  "media.net",
  "yieldmo.com",
  "sharethrough.com",
  "sonobi.com",
  "teads.tv",
  "spotxchange.com",
  "springserve.com",
  "loopme.me",
  "adform.net",
  "mgid.com",
  "mtag.pw",
  "popmyads.com",
  "popunder.net",
  "onclickmega.com",
  "onclickpredictiv.com",
  "onclickcalloff.com",
  "adcashrevenue.com",
  // trackers/pixels
  "facebook.net",
  "clarity.ms",
  "mc.yandex.ru",
  "matomo.cloud",
  "statcounter.com",
  "histats.com",
  "offermatica.com",
  // crypto miners (drive-by CPU theft)
  "authedmine.com",
  "jsecoin.com",
  "coinhave.com",
  "coinerra.com",
  "coinblind.com",
  "webminepool.com",
  "minero.cc",
  "coin-hive.com",
  "cryptolootminer.com",
];

// Path-fragment rules only: first-party paths like a bundled prebid.js build
// must not trip these, so keep the list to obvious ad-serving path segments.
const BLOCKED_KEYWORDS = ["/ads/", "/adserver", "/pagead/", "/banner-ad", "/popunder"];

let blockedCount = 0;
let adblockEnabled = true;

// ── Cloudflare pre-warm for wall-guarded hosters ─────────────────────────────
// multiembed.mov redirects to streamingnow.mov which sits behind a Cloudflare
// managed challenge. Managed challenges usually auto-solve for a genuine
// browser fingerprint, so we race it in a hidden window the first time a
// player actually requests the domain: whichever context solves first plants
// the cf_clearance cookie in the shared session, and the visible iframe
// loads straight through. Interactive challenges still fall back to the
// user clicking inside the iframe once.
const cfPrewarmed = new Set<string>();

function prewarmCloudflare(ses: Session, url: string, host: string) {
  if (cfPrewarmed.has(host)) return;
  cfPrewarmed.add(host);
  const w = new BrowserWindow({
    show: false,
    width: 480,
    height: 480,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  void w.loadURL(url).catch(() => {});
  let checks = 0;
  const timer = setInterval(() => {
    checks++;
    ses.cookies
      .get({ domain: host.replace(/^www\./, "") })
      .then((cookies) => {
        if (cookies.some((c) => c.name === "cf_clearance") || checks > 30) {
          clearInterval(timer);
          if (!w.isDestroyed()) w.destroy();
        }
      })
      .catch(() => {});
  }, 2000);
}

const CF_WALL_DOMAINS = /(^|\.)multiembed\.mov$|(^|\.)streamingnow\.mov$/;

const statsSubs = new Set<() => void>();

function shouldBlock(url: string): boolean {
  if (!adblockEnabled) return false;
  let host: string;
  let path = "";
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    host = u.hostname;
    path = u.pathname;
  } catch {
    return false;
  }
  for (const suffix of BLOCKED_DOMAIN_SUFFIXES) {
    if (host === suffix || host.endsWith(`.${suffix}`)) return true;
  }
  return BLOCKED_KEYWORDS.some((kw) => path.includes(kw));
}

export function registerNetIpc(ses: Session) {
  const filter = { urls: ["http://*/*", "https://*/*"] };

  // ── Ad-block ────────────────────────────────────────────────────────────────
  ses.webRequest.onBeforeRequest(filter, (details, callback) => {
    if (shouldBlock(details.url)) {
      blockedCount++;
      statsSubs.forEach((fn) => fn());
      callback({ cancel: true });
      return;
    }
    // Kick the Cloudflare pre-warm when a player document first hits a
    // wall-guarded hoster.
    if (details.resourceType === "mainFrame" || details.resourceType === "subFrame") {
      try {
        const u = new URL(details.url);
        if (CF_WALL_DOMAINS.test(u.hostname)) prewarmCloudflare(ses, details.url, u.hostname);
      } catch {
        /* not a URL we care about */
      }
    }
    callback({});
  });

  // ── Clean UA + intercept headers for picky hosters ──────────────────────────
  ses.webRequest.onBeforeSendHeaders(filter, (details, callback) => {
    const headers = { ...details.requestHeaders };
    const host = (() => {
      try {
        return new URL(details.url).hostname;
      } catch {
        return "";
      }
    })();

    try {
      const isIntercept = INTERCEPT_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
      if (isIntercept) {
        // Pretend the request comes from a normal top-level navigation of the
        // hoster itself: consistent UA + no cross-site hints.
        headers["User-Agent"] = CLEAN_UA;
        headers["Sec-Fetch-Site"] = "same-origin";
        headers["Referer"] = `https://${host}/`;
      } else if (host.endsWith("vidfast.vc") || host.endsWith(".vidfast.vc")) {
        headers["User-Agent"] = CLEAN_UA;
      }
    } catch {
      // Malformed Referer/URL must never throw inside the webRequest callback:
      // pass the headers through with any UA cleaning already applied.
    }

    callback({ requestHeaders: headers });
  });

  // ── Strict CSP for our own pages (app UI, not embeds) ─────────────────────
  // file:// responses only, so dev-server and hoster frames are unaffected.
  const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "media-src 'self' blob:",
    "connect-src 'self' https: http://127.0.0.1:* http://localhost:*",
    "frame-src https:",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  ses.webRequest.onHeadersReceived({ urls: ["file://*/*"] }, (details, callback) => {
    const headers: Record<string, string[]> = {};
    // Strip any pre-existing CSP (any casing) — two CSPs intersect and the
    // stricter wins, which makes debugging needless breakage miserable.
    for (const [k, v] of Object.entries(details.responseHeaders ?? {})) {
      if (k.toLowerCase() !== "content-security-policy") headers[k] = v;
    }
    headers["Content-Security-Policy"] = [CSP];
    callback({ responseHeaders: headers });
  });

  // ── IPC ─────────────────────────────────────────────────────────────────────
  ipcMain.handle("adblock:getStats", () => ({ blocked: blockedCount, enabled: adblockEnabled }));
  ipcMain.handle("adblock:setEnabled", (_e, enabled: boolean) => {
    adblockEnabled = Boolean(enabled);
    return { blocked: blockedCount, enabled: adblockEnabled };
  });

  // Push stat updates to the renderer ~ throttled.
  let timer: NodeJS.Timeout | null = null;
  const broadcast = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send("sb:event", "adblock:stats", { blocked: blockedCount, enabled: adblockEnabled });
      }
    }, 500);
  };
  statsSubs.add(broadcast);
}
