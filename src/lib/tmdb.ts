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
let onAuthError: (() => void) | null = null;
let onUnreachable: (() => void) | null = null;

export function setToken(t: string) {
  token = t.trim();
}
export function getToken() {
  return token;
}
export function hasToken() {
  return token.length > 20;
}
export function setApiErrorHandlers(onAuth: () => void, onUnreachable: () => void) {
  onAuthError = onAuth;
  onUnreachable = onUnreachable;
}

const BASE = "https://api.themoviedb.org/3";

// ── Tiny TTL cache ────────────────────────────────────────────────────────────
const cache = new Map<string, { at: number; data: unknown }>();
const TTL = 10 * 60 * 1000;

export function clearTmdbCache() {
  cache.clear();
}

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams({ language: "en-US", ...params });
  const key = `${path}?${qs}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}?${qs}`, {
      headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
    });
  } catch {
    onUnreachable?.();
    throw new Error(`TMDB unreachable: ${path}`);
  }
  if (res.status === 401) {
    onAuthError?.();
    throw new Error("TMDB auth failed (401) — check your API token");
  }
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`);
  const data = (await res.json()) as T;
  cache.set(key, { at: Date.now(), data });
  return data;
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
