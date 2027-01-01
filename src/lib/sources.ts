// ── Player Sources (typed port of Electron PLAYER_SOURCES) ───────────────────
// Each source is a hoster/aggregator embed. The renderer loads its URL in an
// iframe; the main process applies UA cleaning / ad-block / intercepts per
// source flags (see electron/ipc/net.ts).

export type IdType = "tmdb" | "imdb" | "kinopoisk" | "anilist";

export interface PlayerSource {
  id: string;
  label: string;
  tag: string | null;
  note: string | null;
  /** progress tracking via postMessage from the embed works */
  supportsProgress: boolean;
  /** video sits in a nested iframe → progress via main-process frame query */
  progressViaFrames?: boolean;
  /** no quality-change reset → don't "seek back" after manual rewind */
  skipResetGuard?: boolean;
  /** needs a clean Chromium UA (main process rewrites the header) */
  cleanUserAgent?: boolean;
  /** required transparent webRequest intercept to load at all */
  needsIntercept?: boolean;
  /** id the embed expects */
  idType?: IdType;
  /** only movies implemented upstream */
  movieOnly?: boolean;
  /** hex without '#' */
  colorParam?: string | null;
  /** hex with '#' */
  colorWithHash?: boolean;
  /** ISO 639-1 subtitle/audio lang param name */
  langParam?: string | null;
  /** fixed query params */
  params: Record<string, string>;
  /** anime-capable (has dedicated anime route) */
  supportsAnime?: boolean;
  /** async source (resolves real URL at runtime, e.g. HiAnime) */
  async?: boolean;
  movieUrl: (id: string) => string;
  tvUrl: (id: string, season: number, ep: number) => string;
  animeUrl?: (anilistId: number, ep: number, lang: "sub" | "dub") => string;
}

export const PLAYER_SOURCES: PlayerSource[] = [
  {
    id: "vidsrc",
    label: "VidSrc",
    tag: null,
    note: null,
    supportsProgress: true,
    progressViaFrames: true,
    colorParam: null,
    langParam: "ds_lang",
    params: { autoplay: "1" },
    needsIntercept: true,
    movieUrl: (id) => `https://vsembed.su/embed/movie/${id}`,
    tvUrl: (id, season, ep) => `https://vsembed.su/embed/tv/${id}/${season}/${ep}`,
  },
  {
    id: "vidfast",
    label: "Vidfast",
    tag: null,
    note: null,
    supportsProgress: true,
    cleanUserAgent: true,
    colorParam: "theme",
    langParam: "sub",
    params: { autoPlay: "true", poster: "true", title: "true", pip: "hide" },
    movieUrl: (id) => `https://vidfast.vc/movie/${id}`,
    tvUrl: (id, season, ep) => `https://vidfast.vc/tv/${id}/${season}/${ep}`,
  },
  {
    id: "vidlove",
    label: "Vidlove",
    tag: null,
    note: null,
    supportsProgress: true,
    colorParam: "primarycolor",
    params: { autoplay: "true", autonext: "false", tour: "true", showNextEpisode: "false", hideautonext: "true", hidenextbutton: "true" },
    movieUrl: (id) => `https://player.vidlove.cc/embed/movie/${id}`,
    tvUrl: (id, season, ep) => `https://player.vidlove.cc/embed/tv/${id}/${season}/${ep}`,
  },
  {
    id: "aether",
    label: "Aether",
    tag: null,
    note: "Multi Lang",
    supportsProgress: true,
    colorParam: null,
    langParam: null,
    params: {},
    movieUrl: (id) => `https://aether.ist/media/tmdb-movie-${id}`,
    tvUrl: (id, season, ep) => `https://aether.ist/media/tmdb-tv-${id}/${season}/${ep}`,
  },
  {
    id: "vidrift",
    label: "Vidrift",
    tag: null,
    note: "Multi Lang, Anime ✓",
    supportsProgress: true,
    colorParam: "brandColor",
    langParam: "sub",
    params: { title: "true", hide: "next,episodes,cast" },
    movieUrl: (id) => `https://embed.vidrift.net/embed/movie/${id}`,
    tvUrl: (id, season, ep) => `https://embed.vidrift.net/embed/tv/${id}/${season}/${ep}`,
  },
  {
    id: "vidnest",
    label: "Vidnest",
    tag: null,
    note: "Anime ✓",
    supportsProgress: true,
    progressViaFrames: false,
    supportsAnime: true,
    colorParam: null,
    langParam: null,
    params: {},
    movieUrl: (id) => `https://vidnest.fun/movie/${id}`,
    tvUrl: (id, season, ep) => `https://vidnest.fun/tv/${id}/${season}/${ep}`,
    animeUrl: (anilistId, ep, lang) => `https://vidnest.fun/anime/${anilistId}/${ep}/${lang}`,
  },
  {
    id: "devideosrc",
    label: "DeVideoSrc",
    tag: null,
    note: "🇩🇪",
    supportsProgress: true,
    progressViaFrames: true,
    skipResetGuard: true,
    idType: "imdb",
    needsIntercept: true,
    colorParam: "color",
    colorWithHash: true,
    langParam: null,
    params: { autoplay: "1", muted: "0" },
    movieUrl: (id) => `https://devideosrc.co/custom/movie/${id}`,
    tvUrl: (id, season, ep) => `https://devideosrc.co/custom/serial/${id}/${season}/${ep}`,
  },
  {
    id: "frembed",
    label: "Frembed",
    tag: null,
    note: "🇫🇷",
    supportsProgress: true,
    progressViaFrames: true,
    skipResetGuard: true,
    needsIntercept: true,
    colorParam: null,
    langParam: null,
    params: {},
    movieUrl: (id) => `https://frembed.uno/embed/movie/${id}`,
    tvUrl: (id, season, ep) => `https://frembed.uno/embed/serie/${id}?sa=${season}&epi=${ep}`,
  },
  {
    id: "kinohub",
    label: "KinoHub",
    tag: null,
    note: "🇷🇺",
    supportsProgress: true,
    progressViaFrames: true,
    idType: "kinopoisk",
    needsIntercept: true,
    movieOnly: true,
    colorParam: null,
    langParam: null,
    params: {},
    movieUrl: (id) => `https://on.kinohub.vip/movie/${id}`,
    tvUrl: () => "",
  },
  {
    id: "vidlink",
    label: "VidLink",
    tag: null,
    note: "fresh — DRM titles may fail",
    supportsProgress: false,
    colorParam: null,
    langParam: null,
    params: {},
    movieUrl: (id) => `https://vidlink.pro/movie/${id}`,
    tvUrl: (id, season, ep) => `https://vidlink.pro/tv/${id}/${season}/${ep}`,
  },
  {
    id: "multiembed",
    label: "MultiEmbed",
    tag: null,
    note: "multihoster — may ask a bot check once",
    supportsProgress: false,
    idType: "imdb",
    colorParam: null,
    langParam: null,
    params: {},
    movieUrl: (id) => `https://multiembed.mov/?video_id=${id}`,
    tvUrl: (id, season, ep) => `https://multiembed.mov/?video_id=${id}&s=${season}&e=${ep}`,
  },
  {
    id: "hianime",
    label: "HiAnime",
    tag: "ANIME",
    note: null,
    supportsProgress: true,
    async: true,
    params: {},
    movieUrl: () => "https://hianime.at",
    tvUrl: () => "https://hianime.at",
  },
];

export const getSource = (id: string): PlayerSource =>
  PLAYER_SOURCES.find((s) => s.id === id) ?? PLAYER_SOURCES[0];

export interface SourceUrlOpts {
  /** accent hex, with or without '#' */
  accent?: string | null;
  /** ISO 639-1 subtitle language */
  subtitleLang?: string | null;
  /** external ids when the source needs them */
  imdbId?: string | null;
  kinopoiskId?: string | null;
}

export function getSourceUrl(
  sourceId: string,
  type: "movie" | "tv",
  tmdbId: number,
  season: number | null,
  ep: number | null,
  opts: SourceUrlOpts = {},
): string {
  const src = getSource(sourceId);
  if (src.async) return src.movieUrl("");

  const rawId =
    src.idType === "imdb"
      ? (opts.imdbId ?? "")
      : src.idType === "kinopoisk"
        ? (opts.kinopoiskId ?? "")
        : String(tmdbId);

  const base = type === "movie" || src.movieOnly ? src.movieUrl(rawId) : src.tvUrl(rawId, season ?? 1, ep ?? 1);

  const params = new URLSearchParams(src.params);
  if (src.colorParam && opts.accent) {
    const hex = opts.accent.replace(/^#/, "");
    params.set(src.colorParam, src.colorWithHash ? `#${hex}` : hex);
  }
  if (src.langParam && opts.subtitleLang) params.set(src.langParam, opts.subtitleLang);
  const qs = params.toString();
  if (!qs) return base;
  // frembed already carries ?sa=…&epi=…
  return base + (base.includes("?") ? "&" : "?") + qs;
}

// External-id resolution (IMDb via TMDB appended; Kinopoisk via Wikidata —
// ported to electron/ipc/net.ts in v3; here we only expose needs.)
export const sourceNeedsImdb = (id: string) => getSource(id).idType === "imdb";
export const sourceNeedsKinopoisk = (id: string) => getSource(id).idType === "kinopoisk";
export const sourceIsMovieOnly = (id: string) => getSource(id).movieOnly ?? false;
