import { ipcMain, app } from "electron";
import * as fs from "node:fs";
import * as path from "node:path";

// ── JSON key/value storage in userData ────────────────────────────────────────

const file = () => path.join(app.getPath("userData"), "storage.json");

let data: Record<string, unknown> | null = null;

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function load(): Record<string, unknown> {
  if (data) return data;
  try {
    const parsed = JSON.parse(fs.readFileSync(file(), "utf8"));
    // A valid non-object JSON file must not become bad state.
    data = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    data = {};
  }
  return data!;
}

function save() {
  try {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    // Atomic write: a crash mid-write must not corrupt the store.
    const tmp = `${file()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    if (fs.existsSync(file())) fs.copyFileSync(file(), `${file()}.bak`);
    fs.renameSync(tmp, file());
  } catch (e) {
    console.error("[storage] save failed", e);
  }
}

export function registerStorageIpc() {
  ipcMain.handle("storage:get", (_e, key: string) => {
    if (typeof key !== "string" || UNSAFE_KEYS.has(key)) return null;
    return load()[key] ?? null;
  });
  ipcMain.handle("storage:set", (_e, key: string, value: unknown) => {
    if (typeof key !== "string" || !key || UNSAFE_KEYS.has(key)) return false;
    load()[key] = value;
    save();
    return true;
  });
}

// ── External id resolution (IMDb via TMDB) ────────────────────────────────────
// Needs the user's TMDB token, which lives in the renderer. The renderer passes
// it along; we cache results in-memory for the session.

const imdbCache = new Map<string, string | null>();
const IMDB_CACHE_MAX = 5000;

ipcMain.handle("ids:imdb", async (_e, type: string, tmdbId: number, token?: string) => {
  if (type !== "movie" && type !== "tv") return null;
  const cacheKey = `${type}:${tmdbId}`;
  if (imdbCache.has(cacheKey)) return imdbCache.get(cacheKey)!;
  if (!token) return null;
  try {
    const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}/external_ids`, {
      headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { imdb_id?: string | null };
    const imdb = json.imdb_id ?? null;
    if (imdbCache.size >= IMDB_CACHE_MAX) imdbCache.clear();
    imdbCache.set(cacheKey, imdb);
    return imdb;
  } catch {
    return null;
  }
});
