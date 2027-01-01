import { useEffect, useMemo, useRef, useState } from "react";
import { getSourceUrl, PLAYER_SOURCES, sourceIsMovieOnly, sourceNeedsImdb, getSource } from "../lib/sources";
import { usePlayer } from "../store/player";
import { useLibrary, useSettings } from "../store/app";
import { api } from "../store/app";

// ── Player host ───────────────────────────────────────────────────────────────
// Fullscreen modal that loads a hoster embed in a sandboxed iframe and handles
// source switching, progress persistence, and next/prev episode.

export default function PlayerHost() {
  const { target, sourceId, setSource, close } = usePlayer();
  const { settings } = useSettings();
  if (!target) return null;
  return <PlayerModal key={`${target.type}:${target.id}:${target.season ?? ""}:${target.episode ?? ""}`} onDone={close} />;
}

function PlayerModal({ onDone }: { onDone: () => void }) {
  const { target, sourceId, setSource } = usePlayer();
  const { settings } = useSettings();
  const { saveProgress, markWatched } = useLibrary();
  const [imdbId, setImdbId] = useState<string | null>(target?.imdbId ?? null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const startedAt = useRef(Date.now());
  const closeRef = useRef(onDone);
  closeRef.current = onDone;

  const effectiveSource = sourceId ?? settings.defaultSource;

  // Resolve IMDb id lazily when the source needs it.
  useEffect(() => {
    if (!target || !sourceNeedsImdb(effectiveSource)) return;
    if (imdbId) return;
    void api()
      ?.ids.getImdbId(target.type, target.id, useSettings.getState().settings.tmdbToken || undefined)
      .then((v) => v && setImdbId(v));
  }, [target, effectiveSource, imdbId]);

  const url = useMemo(() => {
    if (!target) return "";
    return getSourceUrl(
      effectiveSource,
      target.type,
      target.id,
      target.season ?? null,
      target.episode ?? null,
      {
        accent: settings.accent,
        subtitleLang: settings.subtitleLang || null,
        imdbId,
      },
    );
  }, [target, effectiveSource, settings.accent, settings.subtitleLang, imdbId]);

  // Persist progress + mark watched on close/unmount.
  useEffect(() => {
    if (!target) return;
    const lib = useLibrary.getState();
    return () => {
      lib.markWatched(
        lib.toItem({
          id: target.id,
          mediaType: target.type,
          title: target.title,
          posterPath: target.posterPath,
          backdropPath: target.backdropPath,
          year: target.year,
        }),
      );
      if (target.type === "tv") {
        lib.saveProgress(
          lib.toItem({
            id: target.id,
            mediaType: target.type,
            title: target.title,
            posterPath: target.posterPath,
            backdropPath: target.backdropPath,
            year: target.year,
          }),
          target.season,
          target.episode,
        );
      }
    };
  }, [target]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!target) return null;

  // next episode?
  const nextEp =
    target.type === "tv" && target.episodes && target.episode != null
      ? target.episodes.find((e) => e.episodeNumber === target.episode! + 1)
      : undefined;

  const available = PLAYER_SOURCES.filter(
    (s) => !s.async && (!sourceIsMovieOnly(s.id) || target.type === "movie"),
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur">
      {/* top bar */}
      <div className="flex items-center gap-3 px-5 py-3">
        <button
          onClick={onDone}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
          title="Close (Esc)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{target.title}</p>
          <p className="text-[11px] text-[var(--text-dim)]">
            {getSource(effectiveSource).label}
            {loadError && <span className="ml-2 text-red-400">— failed to load? try another source</span>}
          </p>
        </div>

        {/* source switcher */}
        <select
          value={effectiveSource}
          onChange={(e) => {
            setLoadError(false);
            setSource(e.target.value);
          }}
          className="rounded-lg border border-white/15 bg-[var(--bg-raise)] px-3 py-1.5 text-xs outline-none"
        >
          {available.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
              {s.note ? ` (${s.note})` : ""}
            </option>
          ))}
        </select>

        <button
          onClick={() => {
            setLoadError(false);
            setReloadKey((k) => k + 1);
          }}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
          title="Reload player"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 12a9 9 0 1 1-2.6-6.3M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {nextEp && (
          <button
            onClick={() => usePlayer.getState().open({ ...target, episode: nextEp.episodeNumber, title: `${target.title.split(" — ")[0]} — S${nextEp.seasonNumber} E${nextEp.episodeNumber} · ${nextEp.name}` })}
            className="accent-bg rounded-lg px-4 py-2 text-xs font-bold"
            title={`Next: ${nextEp.name}`}
          >
            Next episode →
          </button>
        )}
      </div>

      {/* player */}
      <div className="relative flex-1 px-5 pb-5">
        <iframe
          key={`${effectiveSource}:${reloadKey}`}
          src={url}
          className="h-full w-full rounded-lg bg-black"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation allow-forms allow-popups"
          onLoad={() => setLoadError(false)}
          onError={() => setLoadError(true)}
        />
        <div className="pointer-events-none absolute inset-x-5 bottom-5 top-0 rounded-lg ring-1 ring-white/10" />
      </div>
    </div>
  );
}
