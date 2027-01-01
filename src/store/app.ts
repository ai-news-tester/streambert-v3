import { create } from "zustand";

// ── Window API (preload bridge) ───────────────────────────────────────────────

export interface AdblockStats {
  blocked: number;
  enabled: boolean;
}

export interface WindowApi {
  storage: {
    get: (key: string) => Promise<unknown>;
    set: (key: string, value: unknown) => Promise<void>;
  };
  adblock: {
    getStats: () => Promise<AdblockStats>;
    setEnabled: (enabled: boolean) => Promise<void>;
    onUpdate: (cb: (stats: AdblockStats) => void) => () => void;
  };
  ids: {
    getImdbId: (type: "movie" | "tv", tmdbId: number, token?: string) => Promise<string | null>;
  };
  window: {
    minimize: () => void;
    maximize: () => void;
    close: () => void;
  };
  popout: {
    open: (target: unknown) => Promise<boolean>;
  };
  rpc: {
    setEnabled: (enabled: boolean) => Promise<void>;
    activity: (activity: Record<string, unknown> | null) => Promise<void>;
  };
  tmdb: {
    getProxyPort: () => Promise<number | null>;
  };
  shell: {
    openExternal: (url: string) => Promise<boolean>;
  };
}

declare global {
  interface Window {
    streambert?: WindowApi;
  }
}

export const api = (): WindowApi | undefined => (typeof window !== "undefined" ? window.streambert : undefined);

// ── Navigation ────────────────────────────────────────────────────────────────

export type View =
  | { name: "home" }
  | { name: "search"; query?: string }
  | { name: "movie"; id: number }
  | { name: "tv"; id: number }
  | { name: "library" }
  | { name: "settings" };

interface NavState {
  stack: View[];
  current: View;
  push: (v: View) => void;
  back: () => void;
  replace: (v: View) => void;
  home: () => void;
  canBack: () => boolean;
}

export const useNav = create<NavState>((set, get) => ({
  stack: [],
  current: { name: "home" },
  push: (v) =>
    set((s) =>
      // Navigating to the view already on top must not grow the stack
      JSON.stringify(s.current) === JSON.stringify(v)
        ? s
        : { stack: [...s.stack, s.current], current: v },
    ),
  back: () =>
    set((s) => {
      const stack = [...s.stack];
      const current = stack.pop() ?? { name: "home" as const };
      return { stack, current };
    }),
  replace: (v) => set({ current: v }),
  home: () => set({ stack: [], current: { name: "home" } }),
  canBack: () => get().stack.length > 0,
}));

// ── Settings ──────────────────────────────────────────────────────────────────

export interface Settings {
  tmdbToken: string;
  defaultSource: string;
  accent: string; // hex with #
  adblockEnabled: boolean;
  subtitleLang: string; // ISO 639-1, "" = none
  playInPopout: boolean;
  discordRpc: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  tmdbToken: "",
  defaultSource: "vidfast",
  accent: "#e50914",
  adblockEnabled: true,
  subtitleLang: "en",
  playInPopout: false,
  discordRpc: true,
};

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem("sb3.settings");
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS;
}

interface SettingsState {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}

export const useSettings = create<SettingsState>((set, get) => ({
  settings: loadSettings(),
  update: (patch) => {
    const settings = { ...get().settings, ...patch };
    localStorage.setItem("sb3.settings", JSON.stringify(settings));
    set({ settings });
  },
}));

// ── Library ───────────────────────────────────────────────────────────────────

export interface LibraryItem {
  id: number; // tmdb id
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  year: number | null;
  addedAt: number;
  // progress
  season?: number;
  episode?: number;
  positionSeconds?: number;
  updatedAt?: number;
}

export type LibraryMap = Record<string, LibraryItem>; // key `${mediaType}:${id}`

const key = (item: Pick<LibraryItem, "mediaType" | "id">) => `${item.mediaType}:${item.id}`;

function loadLibrary(): { watchlist: LibraryMap; watched: LibraryMap; progress: LibraryMap } {
  try {
    return {
      watchlist: JSON.parse(localStorage.getItem("sb3.watchlist") ?? "{}"),
      watched: JSON.parse(localStorage.getItem("sb3.watched") ?? "{}"),
      progress: JSON.parse(localStorage.getItem("sb3.progress") ?? "{}"),
    };
  } catch {
    return { watchlist: {}, watched: {}, progress: {} };
  }
}

interface LibraryState {
  watchlist: LibraryMap;
  watched: LibraryMap;
  progress: LibraryMap;
  toItem: (m: {
    id: number;
    mediaType: "movie" | "tv";
    title: string;
    posterPath: string | null;
    backdropPath: string | null;
    year: number | null;
  }) => LibraryItem;
  toggleWatchlist: (item: LibraryItem) => void;
  inWatchlist: (mediaType: string, id: number) => boolean;
  markWatched: (item: LibraryItem) => void;
  isWatched: (mediaType: string, id: number) => boolean;
  saveProgress: (item: LibraryItem, season?: number, episode?: number, positionSeconds?: number) => void;
  getProgress: (mediaType: string, id: number) => LibraryItem | undefined;
  removeProgress: (mediaType: string, id: number) => void;
}

function persist(map: LibraryMap, name: string) {
  localStorage.setItem(name, JSON.stringify(map));
}

export const useLibrary = create<LibraryState>((set, get) => {
  const initial = loadLibrary();
  return {
    ...initial,
    toItem: (m) => ({ ...m, addedAt: Date.now() }),
    toggleWatchlist: (item) =>
      set((s) => {
        const watchlist = { ...s.watchlist };
        const k = key(item);
        if (watchlist[k]) delete watchlist[k];
        else watchlist[k] = item;
        persist(watchlist, "sb3.watchlist");
        return { watchlist };
      }),
    inWatchlist: (mediaType, id) => Boolean(get().watchlist[`${mediaType}:${id}`]),
    markWatched: (item) =>
      set((s) => {
        const watched = { ...s.watched, [key(item)]: { ...item, updatedAt: Date.now() } };
        persist(watched, "sb3.watched");
        return { watched };
      }),
    isWatched: (mediaType, id) => Boolean(get().watched[`${mediaType}:${id}`]),
    saveProgress: (item, season, episode, positionSeconds) =>
      set((s) => {
        const progress = {
          ...s.progress,
          [key(item)]: { ...item, season, episode, positionSeconds, updatedAt: Date.now() },
        };
        persist(progress, "sb3.progress");
        return { progress };
      }),
    getProgress: (mediaType, id) => get().progress[`${mediaType}:${id}`],
    removeProgress: (mediaType, id) =>
      set((s) => {
        const progress = { ...s.progress };
        delete progress[`${mediaType}:${id}`];
        persist(progress, "sb3.progress");
        return { progress };
      }),
  };
});
