import { app, BrowserWindow, ipcMain, session, shell } from "electron";
import * as path from "node:path";
import { registerNetIpc } from "./ipc/net";
import { registerStorageIpc } from "./ipc/storage";
import { registerDiscordIpc, discordShutdown } from "./ipc/discord";
import { registerTmdbProxyIpc } from "./ipc/tmdbProxy";

const isDev = !app.isPackaged;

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
      sandbox: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url, disposition }) => {
    // Hoster players fire silent ad pop-unders as "new-window"; deny those.
    // Genuine user clicks arrive as *-tab and open in the system browser.
    if (/^https?:/i.test(url) && disposition.endsWith("-tab")) shell.openExternal(url);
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
ipcMain.on("win:minimize", () => BrowserWindow.getFocusedWindow()?.minimize());
ipcMain.on("win:maximize", () => {
  const w = BrowserWindow.getFocusedWindow();
  if (w?.isMaximized()) w.unmaximize();
  else w?.maximize();
});
ipcMain.on("win:close", () => BrowserWindow.getFocusedWindow()?.close());

// ── Popout player ─────────────────────────────────────────────────────────────
// Small always-closable window hosting the same player embed.
// Embeds must never spawn popup windows or ask for notifications —
// hoster players abuse both for ads.
function attachEmbedGuards(wc: Electron.WebContents) {
  wc.session.setPermissionRequestHandler((_wc2, permission, callback) => {
    callback(permission !== "notifications");
  });
}
ipcMain.handle("popout:open", (_e, target: Record<string, unknown>) => {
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
      sandbox: false,
    },
  });
  pop.webContents.setWindowOpenHandler(({ url, disposition }) => {
    if (/^https?:/i.test(url) && disposition.endsWith("-tab")) shell.openExternal(url);
    return { action: "deny" };
  });
  attachEmbedGuards(pop.webContents);
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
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
