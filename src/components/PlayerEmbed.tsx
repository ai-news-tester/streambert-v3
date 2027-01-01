import { useEffect, useMemo, useState } from "react";
import { detail, episodes as fetchEpisodes } from "../lib/tmdb";
import { getSourceUrl, PLAYER_SOURCES, sourceIsMovieOnly, sourceNeedsImdb, getSource } from "../lib/sources";
import type { Episode, SeasonSummary } from "../lib/types";
import { useSettings, api } from "../store/app";
import { usePlayer, type PlayTarget } from "../store/player";

// ── Player embed (shared by main-window modal and popout window) ──────────────
// Presentational: loads the hoster iframe, handles source switching, reload,
// IMDb-id resolution, and optional next-episode. Callers own the chrome.

interface Props {
  target: PlayTarget;
  onClose?: () => void;
  /** jump straight back to the app's home screen (main window only) */
  onMenu?: () => void;
  onNext?: (ep: Episode) => void;
}

export default function PlayerEmbed({ target, onClose, onMenu, onNext }: Props) {
  const { settings } = useSettings();
  const storedSourceId = usePlayer((s) => s.sourceId);
  const setStoredSource = usePlayer((s) => s.setSource);
  const [imdbId, setImdbId] = useState<string | null>(target.imdbId ?? null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [seasons, setSeasons] = useState<SeasonSummary[]>([]);
  const [seasonEps, setSeasonEps] = useState<Episode[]>(target.episodes ?? []);
  const [switching, setSwitching] = useState(false);

  const available = PLAYER_SOURCES.filter(
    (s) => !s.async && (!sourceIsMovieOnly(s.id) || target.type === "movie"),
  );
  // The stored choice may not fit this target (e.g. a movie-only source while
  // playing a show) — fall back without losing the stored choice.
  const preferred = storedSourceId ?? settings.defaultSource;
  const sourceId = available.some((s) => s.id === preferred) ? preferred : (available[0]?.id ?? "vidsrc");

  // Resolve IMDb id lazily when the source needs it.
  useEffect(() => {
    if (!sourceNeedsImdb(sourceId) || imdbId) return;
    void api()
      ?.ids.getImdbId(target.type, target.id, useSettings.getState().settings.tmdbToken || undefined)
      .then((v) => v && setImdbId(v))
      .catch(() => setLoadError(true));
  }, [target, sourceId, imdbId]);

  const needsImdb = sourceNeedsImdb(sourceId) && !imdbId;

  const url = useMemo(
    () =>
      getSourceUrl(sourceId, target.type, target.id, target.season ?? null, target.episode ?? null, {
        accent: settings.accent,
        subtitleLang: settings.subtitleLang || null,
        imdbId,
      }),
    [target, sourceId, settings.accent, settings.subtitleLang, imdbId],
  );

  const nextEp =
    target.type === "tv" && target.episodes && target.episode != null
      ? target.episodes.find((e) => e.episodeNumber === target.episode! + 1)
      : undefined;

  // Cross-origin iframe load errors don't bubble to us — use a watchdog.
  useEffect(() => {
    setFrameLoaded(false);
  }, [url, reloadKey]);
  useEffect(() => {
    if (frameLoaded || needsImdb) return;
    const t = setTimeout(() => setLoadError(true), 20000);
    return () => clearTimeout(t);
  }, [frameLoaded, needsImdb, url, reloadKey]);

  // ── Season/episode picker data (tv) ───────────────────────────────────
  const isTv = target.type === "tv";
  useEffect(() => {
    if (!isTv) return;
    let alive = true;
    detail("tv", target.id)
      .then((d) => alive && setSeasons(d.seasons.filter((s) => s.seasonNumber > 0)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isTv, target.id]);
  useEffect(() => {
    if (!isTv) return;
    let alive = true;
    fetchEpisodes("tv", target.id, target.season ?? 1)
      .then((e) => alive && setSeasonEps(e))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isTv, target.id, target.season]);

  function switchSeason(season: number) {
    if (switching) return;
    setSwitching(true);
    setLoadError(false);
    fetchEpisodes("tv", target.id, season)
      .then((e) => {
        setSeasonEps(e);
        usePlayer.setState({ target: { ...target, season, episode: 1, episodes: e } });
      })
      .catch(() => {})
      .finally(() => setSwitching(false));
  }

  function switchEpisode(episode: number) {
    setLoadError(false);
    usePlayer.setState({ target: { ...target, episode, episodes: seasonEps } });
  }

  return (
    <div className="flex h-full flex-col bg-black">
      {/* top bar */}
      <div className="flex items-center gap-3 px-5 py-3">
        {onClose && (
          <button
            onClick={onMenu ?? onClose}
            className="accent-bg flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-bold"
            title="Back to menu (closes the player)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M3 12h18M3 6h18M3 18h18" strokeLinecap="round" />
            </svg>
            Menu
          </button>
        )}
        {onClose && (
          <button
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
            title="Close (Esc)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold">{target.title}</p>
            <span
              className="accent-bg shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
              title="Current source — change it in the dropdown on the right"
            >
              {getSource(sourceId).label}
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-dim)]">
            {loadError ? (
              <span className="text-red-400">Failed to load — pick another source from the dropdown →</span>
            ) : (
              <>
                Playing via this source — if it fails, switch in the dropdown →
                {getSource(sourceId).langParam && settings.subtitleLang ? (
                  <span className="ml-2"> · Subs: {settings.subtitleLang} (auto-matched)</span>
                ) : (
                  <span className="ml-2"> · no subtitle hint for this source</span>
                )}
              </>
            )}
          </p>
        </div>

        <select
          value={sourceId}
          onChange={(e) => {
            setLoadError(false);
            setStoredSource(e.target.value);
          }}
          className="rounded-lg border border-white/15 bg-[var(--bg-raise)] px-3 py-1.5 text-xs outline-none"
          title="Switch source"
        >
          {available.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
              {s.note ? ` (${s.note})` : ""}
            </option>
          ))}
        </select>

        {isTv && seasons.length > 0 && (
          <select
            value={target.season ?? 1}
            disabled={switching}
            onChange={(e) => switchSeason(Number(e.target.value))}
            className="rounded-lg border border-white/15 bg-[var(--bg-raise)] px-3 py-1.5 text-xs outline-none"
            title="Season"
          >
            {seasons.map((s) => (
              <option key={s.seasonNumber} value={s.seasonNumber}>
                {s.seasonNumber === 0 ? "Specials" : `Season ${s.seasonNumber}`}
              </option>
            ))}
          </select>
        )}
        {isTv && seasonEps.length > 0 && (
          <select
            value={target.episode ?? 1}
            onChange={(e) => switchEpisode(Number(e.target.value))}
            className="max-w-44 rounded-lg border border-white/15 bg-[var(--bg-raise)] px-3 py-1.5 text-xs outline-none"
            title="Episode"
          >
            {seasonEps.map((ep) => (
              <option key={ep.episodeNumber} value={ep.episodeNumber}>
                E{ep.episodeNumber} · {ep.name}
              </option>
            ))}
          </select>
        )}

        <button
          onClick={() => {
            setLoadError(false);
            setReloadKey((k) => k + 1);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
          title="Reload player"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 12a9 9 0 1 1-2.6-6.3M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {onNext && nextEp && (
          <button onClick={() => onNext(nextEp)} className="accent-bg rounded-lg px-4 py-2 text-xs font-bold" title={`Next: ${nextEp.name}`}>
            Next episode →
          </button>
        )}
      </div>

      {/* iframe */}
      <div className="relative flex-1 px-5 pb-5">
        {needsImdb ? (
          <div className="flex h-full items-center justify-center text-sm text-[var(--text-dim)]">
            Resolving stream ID…
          </div>
        ) : (
          <iframe
            key={`${sourceId}:${reloadKey}`}
            src={url}
            className="h-full w-full rounded-lg bg-black"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            onLoad={() => setFrameLoaded(true)}
            onError={() => setLoadError(true)}
          />
        )}
        <div className="pointer-events-none absolute inset-x-5 bottom-5 top-0 rounded-lg ring-1 ring-white/10" />
      </div>
    </div>
  );
}
