// ── TMDB client for Tizen (no deps, localStorage TTL cache) ──────────────────
// Token comes from js/config.js (__TMDB_TOKEN__ baked at package time) or a
// value the user enters on the TV (stored in localStorage).
(function () {
  "use strict";
  const BASE = "https://api.themoviedb.org/3";
  const TTL = 10 * 60 * 1000;
  const cache = new Map();

  window.StreambertTMDB = {
    getToken() {
      try {
        const stored = localStorage.getItem("sb3.tv.tmdbToken");
        if (stored) return stored;
      } catch (e) { /* private mode */ }
      return typeof __TMDB_TOKEN__ === "string" && __TMDB_TOKEN__ ? __TMDB_TOKEN__ : "";
    },
    setToken(t) {
      try { localStorage.setItem("sb3.tv.tmdbToken", t); } catch (e) { /* ignore */ }
      cache.clear();
    },
    hasToken() { return Boolean(this.getToken()); },

    async get(path, params) {
      const qs = new URLSearchParams({ language: "en-US" });
      Object.keys(params || {}).forEach((k) => params[k] != null && qs.set(k, params[k]));
      const key = path + "?" + qs.toString();
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < TTL) return hit.data;
      const token = this.getToken();
      const res = await fetch(`${BASE}${key}`, {
        headers: { accept: "application/json", Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) throw new Error("TMDB auth failed — check the token in Settings");
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      const data = await res.json();
      cache.set(key, { at: Date.now(), data });
      return data;
    },

    imgUrl(path, size) {
      return path ? `https://image.tmdb.org/t/p/${size || "w342"}${path}` : null;
    },
  };
})();
