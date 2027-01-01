import type {
  CastMember,
  Episode,
  Genre,
  ImageSet,
  MediaDetail,
  MediaSummary,
  MediaType,
  Paged,
  SeasonSummary,
} from "./types";

// ── TMDB client ───────────────────────────────────────────────────────────────
// Token precedence: settings store (user-entered) → build-time default (.env).
// Overridable at runtime via setToken().

let token = "";

// Localhost proxy port (main process, CloudFront edge pinning) for networks
// where the direct api.themoviedb.org edge is unreachable.
let proxyPort: number | null = null;

export function setProxyPort(p: number | null) {
  proxyPort = p;
}
export function getProxyPort() {
  return proxyPort;
}

export function setToken(t: string) {
  token = t.trim();
}
export function getToken() {
  return token;
}
export function hasToken() {
  return token.length > 20;
}
const BASE = "https://api.themoviedb.org/3";

// ── Tiny TTL cache ────────────────────────────────────────────────────────────
const cache = new Map<string, { at: number; data: unknown }>();
const pending = new Map<string, Promise<unknown>>();
const TTL = 10 * 60 * 1000;
const CACHE_MAX = 300;

export function clearTmdbCache() {
  cache.clear();
}

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams({ language: "en-US", ...params });
  const key = `${path}?${qs}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;

  // Deduplicate concurrent requests for the same resource.
  const inflight = pending.get(key);
  if (inflight) return inflight as Promise<T>;

  const exec = (async () => {
    const res = await tmdbFetch(path, qs);
    if (res.status === 401) {
      throw new Error("TMDB auth failed (401) — check your API token");
    }
    if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`);
    const data = (await res.json()) as T;
    cache.set(key, { at: Date.now(), data });
    // Evict expired entries so hours of browsing can't grow the map forever.
    if (cache.size > CACHE_MAX) {
      const now = Date.now();
      for (const [k, v] of cache) if (now - v.at > TTL) cache.delete(k);
    }
    return data;
  })();
  pending.set(key, exec);
  void exec.finally(() => pending.delete(key));
  return exec as Promise<T>;
}

/** Dual auth: v4 read tokens ("eyJ…") go as a Bearer header, v3 API keys
 *  (32-hex) go as an api_key URL parameter — the latter survives middleboxes
 *  that mangle headers. */
export function isV4Token(t: string) {
  return t.trim().startsWith("eyJ");
}

function authQueryAndHeaders(value: string, extraHeaders?: Record<string, string>) {
  const headers: Record<string, string> = { accept: "application/json", ...extraHeaders };
  const qs: Record<string, string> = {};
  const t = value.trim();
  if (isV4Token(t)) headers.Authorization = `Bearer ${t}`;
  else qs.api_key = t;
  return { headers, qs };
}

/** Direct TMDB first; on network failure, fall back to the main-process
 *  localhost proxy (CloudFront edge pinning). HTTP status codes pass through
 *  unchanged — only network-level failures trigger the fallback. */
async function tmdbFetch(path: string, qs: URLSearchParams, extraHeaders?: Record<string, string>): Promise<Response> {
  const auth = authQueryAndHeaders(token, extraHeaders);
  for (const [k, v] of Object.entries(auth.qs)) qs.set(k, v);
  try {
    return await fetch(`${BASE}${path}?${qs}`, { headers: auth.headers, signal: AbortSignal.timeout(8000) });
  } catch (directErr) {
    // Some networks block individual CloudFront edges (EACCES at connect).
    // The main-process proxy rotates edges on every failure, so retry it a
    // few times before giving up.
    if (proxyPort) {
      let lastErr: unknown = directErr;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          return await fetch(`http://127.0.0.1:${proxyPort}${path}?${qs}`, {
            headers: auth.headers,
            signal: AbortSignal.timeout(10000),
          });
        } catch (e) {
          lastErr = e;
        }
      }
      throw lastErr;
    }
    throw directErr;
  }
}

/** Setup-screen helper: verifies a v4 token OR v3 api_key with the same
 *  failover, without touching the global token (no race with in-flight
 *  requests). */
export async function testTmdbToken(t: string): Promise<{ ok: boolean; status?: number; network?: boolean }> {
  const auth = authQueryAndHeaders(t);
  const read = (res: Response) =>
    res.ok ? { ok: true } : { ok: false, status: res.status, network: res.status >= 500 };
  const qs = new URLSearchParams({ language: "en-US", ...auth.qs });
  try {
    return read(await fetch(`${BASE}/configuration?${qs}`, { headers: auth.headers, signal: AbortSignal.timeout(8000) }));
  } catch {
    /* direct failed → try proxy */
  }
  if (proxyPort) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return read(
          await fetch(`http://127.0.0.1:${proxyPort}/configuration?${qs}`, {
            headers: auth.headers,
            signal: AbortSignal.timeout(10000),
          }),
        );
      } catch {
        /* rotate to next edge and retry */
      }
    }
    return { ok: false, network: true };
  }
  return { ok: false, network: true };
}

// ── Mapping helpers ───────────────────────────────────────────────────────────

type RawMulti = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
};

function toSummary(r: RawMulti, fallbackType: MediaType): MediaSummary {
  const type = (r.media_type === "movie" || r.media_type === "tv" ? r.media_type : fallbackType) as MediaType;
  const date = r.release_date ?? r.first_air_date ?? "";
  return {
    id: r.id,
    mediaType: type,
    title: r.title ?? r.name ?? "Untitled",
    overview: r.overview ?? "",
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    rating: r.vote_average ?? 0,
    year: date ? Number(date.slice(0, 4)) : null,
    genreIds: r.genre_ids ?? [],
  };
}

// ── Endpoints ─────────────────────────────────────────────────────────────────

export const imgUrl = (path: string | null, size = "w500") =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

export async function trending(window: "day" | "week" = "day"): Promise<MediaSummary[]> {
  const d = await tmdb<{ results: RawMulti[] }>(`/trending/all/${window}`);
  return d.results.filter((r) => r.media_type === "movie" || r.media_type === "tv").map((r) => toSummary(r, "movie"));
}

export async function list(
  type: MediaType,
  kind: "popular" | "top_rated" | "now_playing" | "upcoming" | "airing_today" | "on_the_air",
  page = 1,
): Promise<Paged<MediaSummary>> {
  const d = await tmdb<{ page: number; results: RawMulti[]; total_pages: number; total_results: number }>(
    `/${type}/${kind}`,
    { page: String(page) },
  );
  return {
    page: d.page,
    totalPages: d.total_pages,
    totalResults: d.total_results,
    results: d.results.map((r) => toSummary(r, type)),
  };
}

export async function discover(type: MediaType, params: Record<string, string>): Promise<Paged<MediaSummary>> {
  const d = await tmdb<{ page: number; results: RawMulti[]; total_pages: number; total_results: number }>(
    `/discover/${type}`,
    params,
  );
  return {
    page: d.page,
    totalPages: d.total_pages,
    totalResults: d.total_results,
    results: d.results.map((r) => toSummary(r, type)),
  };
}

export async function search(query: string, page = 1): Promise<Paged<MediaSummary>> {
  const d = await tmdb<{ page: number; results: RawMulti[]; total_pages: number; total_results: number }>(
    "/search/multi",
    { query, page: String(page), include_adult: "false" },
  );
  return {
    page: d.page,
    totalPages: d.total_pages,
    totalResults: d.total_results,
    results: d.results
      .filter((r) => r.media_type === "movie" || r.media_type === "tv")
      .map((r) => toSummary(r, "movie")),
  };
}

export async function genres(type: MediaType): Promise<Genre[]> {
  const d = await tmdb<{ genres: Genre[] }>(`/genre/${type}/list`);
  return d.genres;
}

interface RawDetail {
  id: number;
  title?: string;
  name?: string;
  tagline?: string | null;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  release_date?: string;
  first_air_date?: string;
  runtime?: number | null;
  episode_run_time?: number[];
  genres?: Genre[];
  status?: string;
  original_language?: string;
  imdb_id?: string | null;
  external_ids?: { imdb_id?: string | null };
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: {
    id: number;
    season_number: number;
    name: string;
    episode_count: number;
    poster_path: string | null;
    air_date: string | null;
    overview: string;
  }[];
  credits?: { cast?: { id: number; name: string; character?: string; profile_path: string | null }[] };
  networks?: { name: string }[];
}

export async function detail(type: MediaType, id: number): Promise<MediaDetail> {
  const d = await tmdb<RawDetail>(`/${type}/${id}`, { append_to_response: "external_ids,credits" });
  const date = d.release_date ?? d.first_air_date ?? "";
  return {
    id: d.id,
    mediaType: type,
    title: d.title ?? d.name ?? "Untitled",
    overview: d.overview ?? "",
    posterPath: d.poster_path ?? null,
    backdropPath: d.backdrop_path ?? null,
    rating: d.vote_average ?? 0,
    year: date ? Number(date.slice(0, 4)) : null,
    genreIds: (d.genres ?? []).map((g) => g.id),
    tagline: d.tagline || null,
    runtime: d.runtime ?? d.episode_run_time?.[0] ?? null,
    genres: d.genres ?? [],
    cast: (d.credits?.cast ?? []).slice(0, 20).map(
      (c): CastMember => ({
        id: c.id,
        name: c.name,
        character: c.character ?? "",
        profilePath: c.profile_path ?? null,
      }),
    ),
    imdbId: d.imdb_id ?? d.external_ids?.imdb_id ?? null,
    status: d.status ?? "",
    seasons: (d.seasons ?? [])
      .filter((s) => s.season_number > 0 && s.episode_count > 0)
      .map(
        (s): SeasonSummary => ({
          id: s.id,
          seasonNumber: s.season_number,
          name: s.name,
          episodeCount: s.episode_count,
          posterPath: s.poster_path,
          airYear: s.air_date ? Number(s.air_date.slice(0, 4)) : null,
          overview: s.overview ?? "",
        }),
      ),
    numberOfSeasons: d.number_of_seasons ?? 0,
    numberOfEpisodes: d.number_of_episodes ?? 0,
    originalLanguage: d.original_language ?? "en",
    networks: (d.networks ?? []).map((n) => n.name),
  };
}

export async function episodes(type: MediaType, id: number, season: number): Promise<Episode[]> {
  if (type !== "tv") return [];
  const d = await tmdb<{
    episodes: {
      id: number;
      episode_number: number;
      season_number: number;
      name: string;
      overview: string;
      still_path: string | null;
      runtime: number | null;
      air_date: string | null;
      vote_average: number;
    }[];
  }>(`/tv/${id}/season/${season}`);
  return d.episodes.map((e) => ({
    id: e.id,
    episodeNumber: e.episode_number,
    seasonNumber: e.season_number,
    name: e.name,
    overview: e.overview ?? "",
    stillPath: e.still_path,
    runtime: e.runtime ?? null,
    airDate: e.air_date ?? null,
    rating: e.vote_average ?? 0,
  }));
}

export async function images(type: MediaType, id: number): Promise<ImageSet> {
  const d = await tmdb<{
    posters: { file_path: string; width: number; height: number }[];
    backdrops: { file_path: string; width: number; height: number }[];
    logos: { file_path: string; width: number; height: number }[];
  }>(`/${type}/${id}/images`, { include_image_language: "en,null" });
  return {
    posters: (d.posters ?? []).map((p) => ({ filePath: p.file_path, width: p.width, height: p.height })),
    backdrops: (d.backdrops ?? []).map((p) => ({ filePath: p.file_path, width: p.width, height: p.height })),
    logos: (d.logos ?? []).map((p) => ({ filePath: p.file_path, width: p.width, height: p.height })),
  };
}
