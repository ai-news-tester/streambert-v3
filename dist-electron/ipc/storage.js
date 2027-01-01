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
exports.registerStorageIpc = registerStorageIpc;
const electron_1 = require("electron");
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
// ── JSON key/value storage in userData ────────────────────────────────────────
const file = () => path.join(electron_1.app.getPath("userData"), "storage.json");
let data = null;
function load() {
    if (data)
        return data;
    try {
        data = JSON.parse(fs.readFileSync(file(), "utf8"));
    }
    catch {
        data = {};
    }
    return data;
}
function save() {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file(), JSON.stringify(data, null, 2));
}
function registerStorageIpc() {
    electron_1.ipcMain.handle("storage:get", (_e, key) => load()[key] ?? null);
    electron_1.ipcMain.handle("storage:set", (_e, key, value) => {
        load()[key] = value;
        save();
    });
}
// ── External id resolution (IMDb via TMDB) ────────────────────────────────────
// Needs the user's TMDB token, which lives in the renderer. The renderer passes
// it along; we cache results in-memory for the session.
const imdbCache = new Map();
electron_1.ipcMain.handle("ids:imdb", async (_e, type, tmdbId, token) => {
    const cacheKey = `${type}:${tmdbId}`;
    if (imdbCache.has(cacheKey))
        return imdbCache.get(cacheKey);
    if (!token)
        return null;
    try {
        const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}/external_ids`, {
            headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
        });
        if (!res.ok)
            return null;
        const json = (await res.json());
        const imdb = json.imdb_id ?? null;
        imdbCache.set(cacheKey, imdb);
        return imdb;
    }
    catch {
        return null;
    }
});
