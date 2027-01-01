"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path = __importStar(require("node:path"));
const net_1 = require("./ipc/net");
const storage_1 = require("./ipc/storage");
const discord_1 = require("./ipc/discord");
const tmdbProxy_1 = require("./ipc/tmdbProxy");
const isDev = !electron_1.app.isPackaged;
let win = null;
function createWindow() {
    win = new electron_1.BrowserWindow({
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
    win.webContents.setWindowOpenHandler(({ url }) => {
        electron_1.shell.openExternal(url);
        return { action: "deny" };
    });
    if (isDev && process.env.VITE_DEV_SERVER_URL) {
        win.loadURL(process.env.VITE_DEV_SERVER_URL);
        if (process.env.SB_DEVTOOLS)
            win.webContents.openDevTools({ mode: "detach" });
    }
    else {
        win.loadFile(path.join(__dirname, "../dist/index.html"));
    }
    // Dev helper: SB_LOG=1 → pipe renderer console to stdout.
    if (process.env.SB_LOG) {
        // Electron <46 emits (event, level, message, line, sourceId); newer emit (event, params).
        win.webContents.on("console-message", ((...args) => {
            const last = args[args.length - 1];
            const params = (last && typeof last === "object" ? last : { message: args[2] });
            console.log(`[renderer] ${params.message ?? JSON.stringify(args[2])}`);
        }));
    }
    // Dev helper: SB_SHOT=/path.png → capture the window after load and exit.
    if (process.env.SB_SHOT) {
        win.webContents.once("did-finish-load", async () => {
            await new Promise((r) => setTimeout(r, Number(process.env.SB_SHOT_DELAY ?? 3500)));
            const img = await win.webContents.capturePage();
            require("node:fs").writeFileSync(process.env.SB_SHOT, img.toPNG());
            electron_1.app.quit();
        });
    }
    win.on("closed", () => {
        win = null;
    });
}
// ── Custom titlebar window controls ───────────────────────────────────────────
electron_1.ipcMain.on("win:minimize", () => electron_1.BrowserWindow.getFocusedWindow()?.minimize());
electron_1.ipcMain.on("win:maximize", () => {
    const w = electron_1.BrowserWindow.getFocusedWindow();
    if (w?.isMaximized())
        w.unmaximize();
    else
        w?.maximize();
});
electron_1.ipcMain.on("win:close", () => electron_1.BrowserWindow.getFocusedWindow()?.close());
// ── Popout player ─────────────────────────────────────────────────────────────
// Small always-closable window hosting the same player embed.
electron_1.ipcMain.handle("popout:open", (_e, target) => {
    const search = new URLSearchParams({ d: JSON.stringify(target) }).toString();
    const pop = new electron_1.BrowserWindow({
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
    if (isDev && process.env.VITE_DEV_SERVER_URL) {
        void pop.loadURL(`${process.env.VITE_DEV_SERVER_URL}/popout.html?${search}`);
    }
    else {
        void pop.loadFile(path.join(__dirname, "../dist/popout.html"), { search });
    }
    return true;
});
// ── Init ──────────────────────────────────────────────────────────────────────
electron_1.app.whenReady().then(() => {
    // Ad-block + UA cleaning + intercepts live on the default session so they
    // apply to every hoster iframe in the app (main + popout windows).
    (0, net_1.registerNetIpc)(electron_1.session.defaultSession);
    (0, storage_1.registerStorageIpc)();
    (0, discord_1.registerDiscordIpc)();
    (0, tmdbProxy_1.registerTmdbProxyIpc)();
    createWindow();
    electron_1.app.on("activate", () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0)
            createWindow();
    });
});
electron_1.app.on("window-all-closed", () => {
    if (process.platform !== "darwin")
        electron_1.app.quit();
});
// Close the Discord RPC socket (and its reconnect/flush timers) before exit.
electron_1.app.on("will-quit", () => {
    (0, discord_1.discordShutdown)();
});
