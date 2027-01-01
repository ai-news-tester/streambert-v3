import { app, BrowserWindow, ipcMain, Menu, session, shell } from "electron";
import * as path from "node:path";
import { registerNetIpc } from "./ipc/net";
import { registerStorageIpc } from "./ipc/storage";
import { registerDiscordIpc, discordShutdown } from "./ipc/discord";
import { registerTmdbProxyIpc } from "./ipc/tmdbProxy";

const isDev = !app.isPackaged;

// Prod has no use for the default menu (Ctrl+R would nuke player state, and
// devtools accelerators invite poking at embeds).
app.whenReady().then(() => Menu.setApplicationMenu(null));

let win: BrowserWindow | null = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 940,
    minHeight: 600,
    backgroundColor: "#0b0b0f",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (process.env.SB_LOG) console.log("[popup blocked]", url);
    return { action: "deny" };
  });
  attachEmbedGuards(win.webContents);

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
    if (process.env.SB_DEVTOOLS) win.webContents.openDevTools({ mode: "detach" });
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  // Dev helper: SB_LOG=1 → pipe renderer console to stdout.
  if (process.env.SB_LOG) {
    // Electron <46 emits (event, level, message, line, sourceId); newer emit (event, params).
    win.webContents.on("console-message" as never, ((...args: unknown[]) => {
      const last = args[args.length - 1];
      const params = (last && typeof last === "object" ? last : { message: args[2] }) as { message?: string };
      console.log(`[renderer] ${params.message ?? JSON.stringify(args[2])}`);
    }) as never);
  }

  // Dev helper: SB_SHOT=/path.png → capture the window after load and exit.
  if (process.env.SB_SHOT) {
    win.webContents.once("did-finish-load", async () => {
      await new Promise((r) => setTimeout(r, Number(process.env.SB_SHOT_DELAY ?? 3500)));
      const img = await win!.webContents.capturePage();
      require("node:fs").writeFileSync(process.env.SB_SHOT!, img.toPNG());
      app.quit();
    });
  }

  win.on("closed", () => {
    win = null;
  });
}

// ── Custom titlebar window controls ───────────────────────────────────────────
// Target the sender window, not "whatever has focus" — right after popout:open
// the focused window may not be the one that asked.
ipcMain.on("win:minimize", (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
ipcMain.on("win:maximize", (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w?.isMaximized()) w.unmaximize();
  else w?.maximize();
});
ipcMain.on("win:close", (e) => BrowserWindow.fromWebContents(e.sender)?.close());

ipcMain.handle("shell:openExternal", (_e, url: string) => {
  // Only known-good https hosts from our own UI ever reach this — embeds cannot.
  const allowed = ["imdb.com", "www.imdb.com", "themoviedb.org", "www.themoviedb.org"];
  try {
    const host = new URL(url).hostname;
    if (typeof url === "string" && /^https:$/i.test(new URL(url).protocol) && allowed.includes(host)) {
      void shell.openExternal(url);
      return true;
    }
  } catch {
    /* fall through */
  }
  return false;
});

// ── Popout player ─────────────────────────────────────────────────────────────────────
// Small always-closable window hosting the same player embed.
// Embeds must never spawn popup windows or ask for notifications —
// hoster players abuse both for ads.
const guardedSessions = new WeakSet<Electron.Session>();

function attachEmbedGuards(wc: Electron.WebContents) {
  const session = wc.session;
  if (!guardedSessions.has(session)) {
    guardedSessions.add(session);
    session.setPermissionRequestHandler((_wc2, permission, callback) => {
      // Embeds only ever need fullscreen/pointer-lock for playback; deny the
      // rest (notifications, geolocation, media, midi, …) — they are ad vectors.
      callback(permission === "fullscreen" || permission === "pointerLock");
    });
    session.setPermissionCheckHandler(
      (_wc2, permission) => permission === "fullscreen" || permission === "pointerLock",
    );
    // Drive-by downloads are a classic streaming-site malware vector; the app
    // has no downloads feature, so cancel every download attempt.
    session.on("will-download", (event, item) => {
      if (process.env.SB_LOG) console.log("[download blocked]", item.getURL());
      event.preventDefault();
    });
  }
  // Framebusting guard: iframes must never navigate our top-level window.
  wc.on("will-navigate", (e, url) => {
    const ours = /^(file:|devtools:)/i.test(url) || (process.env.VITE_DEV_SERVER_URL && url.startsWith(process.env.VITE_DEV_SERVER_URL));
    if (!ours) e.preventDefault();
  });
}
let popoutCount = 0;
ipcMain.handle("popout:open", (_e, target: Record<string, unknown>) => {
  if (popoutCount >= 3) return false; // a frame must not farm windows
  const search = new URLSearchParams({ d: JSON.stringify(target) }).toString();
  const pop = new BrowserWindow({
    width: 1020,
    height: 600,
    minWidth: 640,
    minHeight: 400,
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    title: "Streambert — Player",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  pop.webContents.setWindowOpenHandler(({ url }) => {
    if (process.env.SB_LOG) console.log("[popup blocked]", url);
    return { action: "deny" };
  });
  attachEmbedGuards(pop.webContents);
  popoutCount++;
  pop.once("closed", () => popoutCount--);
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    void pop.loadURL(`${process.env.VITE_DEV_SERVER_URL}/popout.html?${search}`);
  } else {
    void pop.loadFile(path.join(__dirname, "../dist/popout.html"), { search });
  }
  return true;
});

// ── Init ──────────────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  // Ad-block + UA cleaning + intercepts live on the default session so they
  // apply to every hoster iframe in the app (main + popout windows).
  registerNetIpc(session.defaultSession);
  registerStorageIpc();
  registerDiscordIpc();
  registerTmdbProxyIpc();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// Close the Discord RPC socket (and its reconnect/flush timers) before exit.
app.on("will-quit", () => {
  discordShutdown();
});
