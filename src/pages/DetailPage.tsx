import { useEffect, useState } from "react";
import { detail, episodes as fetchEpisodes, imgUrl } from "../lib/tmdb";
import type { Episode, MediaDetail, SeasonSummary } from "../lib/types";
import { useLibrary } from "../store/app";
import { usePlayer } from "../store/player";

function fmtRuntime(min: number | null) {
  if (!min) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function DetailPage({ type, id }: { type: "movie" | "tv"; id: number }) {
  const [data, setData] = useState<MediaDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [season, setSeason] = useState<SeasonSummary | null>(null);
  const [eps, setEps] = useState<Episode[]>([]);
  const [epsLoading, setEpsLoading] = useState(false);
  const [epsErr, setEpsErr] = useState(false);
  const [epsReload, setEpsReload] = useState(0);
  const open = usePlayer((s) => s.open);
  const { watchlist, watched, toggleWatchlist, markWatched } = useLibrary();
  const progress = useLibrary((s) => s.progress[`${type}:${id}`]);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    detail(type, id)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setSeason(d.seasons[0] ?? null);
      })
      .catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
    };
  }, [type, id]);

  useEffect(() => {
    if (type !== "tv" || !season || !data) return;
    let alive = true;
    setEpsLoading(true);
    setEpsErr(false);
    fetchEpisodes("tv", id, season.seasonNumber)
      .then((e) => alive && setEps(e))
      .catch(() => {
        if (!alive) return;
        setEps([]);
        setEpsErr(true);
      })
      .finally(() => alive && setEpsLoading(false));
    return () => {
      alive = false;
    };
  }, [type, id, season, data, epsReload]);

  if (error)
    return (
      <div className="p-10 text-center text-[var(--text-dim)]">
        Failed to load: {error}
      </div>
    );
  if (!data)
    return (
      <div className="p-10">
        <div className="mx-auto mb-6 aspect-[16/7] max-w-5xl animate-pulse rounded-xl bg-[var(--bg-card)]" />
      </div>
    );

  const inList = Boolean(watchlist[`${type}:${id}`]);
  const isWatched = Boolean(watched[`${type}:${id}`]);

  function playMovie() {
    open({
      type: "movie",
      id: data!.id,
      title: data!.title,
      backdropPath: data!.backdropPath,
      posterPath: data!.posterPath,
      year: data!.year,
      imdbId: data!.imdbId,
    });
  }

  function playEpisode(ep: Episode) {
    open({
      type: "tv",
      id: data!.id,
      title: `${data!.title} — S${ep.seasonNumber} E${ep.episodeNumber} · ${ep.name}`,
      backdropPath: ep.stillPath ? imgUrl(ep.stillPath, "w780") : data!.backdropPath,
      posterPath: data!.posterPath,
      year: data!.year,
      imdbId: data!.imdbId,
      season: ep.seasonNumber,
      episode: ep.episodeNumber,
      episodes: eps,
    });
  }

  return (
    <div className="fade-in pb-16">
      {/* Backdrop hero */}
      <div className="relative h-[38vh] min-h-[280px]">
        {imgUrl(data.backdropPath, "w1280") && (
          <img src={imgUrl(data.backdropPath, "w1280")!} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/30 to-transparent" />
      </div>

      <div className="relative mx-auto -mt-40 max-w-5xl px-8">
        <div className="flex gap-6">
          {/* Poster */}
          {imgUrl(data.posterPath, "w342") && (
            <img
              src={imgUrl(data.posterPath, "w342")!}
              alt={data.title}
              className="hidden w-44 shrink-0 rounded-xl shadow-2xl sm:block"
            />
          )}

          <div className="min-w-0 flex-1 pt-2">
            <h1 className="text-3xl font-black leading-tight">{data.title}</h1>
            {data.tagline && <p className="mt-1 italic text-[var(--text-dim)]">{data.tagline}</p>}
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--text-dim)]">
              {data.year && <span>{data.year}</span>}
              {fmtRuntime(data.runtime) && <span>· {fmtRuntime(data.runtime)}</span>}
              {data.rating > 0 && <span>· ★ {data.rating.toFixed(1)}</span>}
              {type === "tv" && data.numberOfSeasons > 0 && <span>· {data.numberOfSeasons} seasons</span>}
              <span className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] uppercase">{data.status}</span>
            </p>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {data.genres.map((g) => (
                <span key={g.id} className="rounded-full bg-white/8 px-2.5 py-0.5 text-[11px] text-[var(--text-dim)]">
                  {g.name}
                </span>
              ))}
            </div>

            <p className="mt-4 max-w-2xl text-sm leading-relaxed">{data.overview || "No description available."}</p>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {type === "movie" ? (
                <button onClick={playMovie} className="accent-bg flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-bold hover:opacity-90">
                  ▶ Play
                </button>
              ) : (
                season && (
                  <button
                    onClick={() => {
                      const first = eps[0];
                      if (first) playEpisode(first);
                    }}
                    disabled={epsLoading || !eps.length}
                    className="accent-bg flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-bold hover:opacity-90 disabled:opacity-40"
                  >
                    ▶ Play S{season.seasonNumber} E1
                  </button>
                )
              )}
              <button
                onClick={() =>
                  toggleWatchlist(
                    useLibrary.getState().toItem({
                      id: data.id,
                      mediaType: type,
                      title: data.title,
                      posterPath: data.posterPath,
                      backdropPath: data.backdropPath,
                      year: data.year,
                    }),
                  )
                }
                className={`rounded-lg px-5 py-2.5 text-sm font-semibold ${
                  inList ? "accent-bg" : "bg-white/10 hover:bg-white/20"
                }`}
              >
                {inList ? "✓ In watchlist" : "+ Watchlist"}
              </button>
              {type === "movie" && (
                <button
                  onClick={() =>
                    markWatched(
                      useLibrary.getState().toItem({
                        id: data.id,
                        mediaType: type,
                        title: data.title,
                        posterPath: data.posterPath,
                        backdropPath: data.backdropPath,
                        year: data.year,
                      }),
                    )
                  }
                  className={`rounded-lg px-5 py-2.5 text-sm font-semibold ${
                    isWatched ? "accent-bg" : "bg-white/10 hover:bg-white/20"
                  }`}
                >
                  {isWatched ? "✓ Watched" : "Mark watched"}
                </button>
              )}
              {data.imdbId && (
                <button
                  onClick={() => void window.streambert?.shell.openExternal(`https://www.imdb.com/title/${data.imdbId}`)}
                  className="rounded-lg bg-white/10 px-4 py-2.5 text-sm font-semibold hover:bg-white/20"
                >
                  IMDb ↗
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Seasons & episodes */}
        {type === "tv" && data.seasons.length > 0 && (
          <div className="mt-10">
            <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
              {data.seasons.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSeason(s)}
                  className={`shrink-0 rounded-lg px-4 py-2 text-sm font-semibold ${
                    season?.id === s.id ? "accent-bg" : "bg-white/8 text-[var(--text-dim)] hover:bg-white/15"
                  }`}
                >
                  {s.name}
                  <span className="ml-2 opacity-60">{s.episodeCount} ep</span>
                </button>
              ))}
            </div>

            {epsErr && (
              <div className="mb-3 flex items-center justify-between rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs">
                <span>Couldn't load episodes.</span>
                <button
                  onClick={() => setEpsReload((k) => k + 1)}
                  className="rounded-lg bg-white/10 px-3 py-1 font-semibold hover:bg-white/20"
                >
                  Retry
                </button>
              </div>
            )}
            {epsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-24 animate-pulse rounded-lg bg-[var(--bg-card)]" />
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {eps.map((ep) => {
                  const epWatched = progress?.season === ep.seasonNumber && progress!.episode! === ep.episodeNumber;
                  return (
                    <button
                      key={ep.id}
                      onClick={() => playEpisode(ep)}
                      className="group flex w-full items-center gap-4 rounded-lg bg-[var(--bg-card)] p-3 text-left transition-colors hover:bg-[var(--bg-raise)]"
                    >
                      {ep.stillPath ? (
                        <img src={imgUrl(ep.stillPath, "w300")!} alt="" className="h-16 w-28 shrink-0 rounded object-cover" />
                      ) : (
                        <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded bg-white/5 text-xs text-[var(--text-dim)]">
                          no preview
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          <span className="accent-text mr-2">E{ep.episodeNumber}</span>
                          {ep.name}
                          {epWatched && <span className="accent-text ml-2 text-[10px]">▶ in progress</span>}
                        </p>
                        <p className="line-clamp-2 text-xs text-[var(--text-dim)]">{ep.overview}</p>
                      </div>
                      <div className="shrink-0 text-xs text-[var(--text-dim)]">
                        {ep.runtime ? `${ep.runtime}m` : ""}
                      </div>
                      <span className="opacity-0 transition-opacity group-hover:opacity-100">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" className="accent-text">
                          <path d="M8 5.5v13l11-6.5z" />
                        </svg>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Cast */}
        {data.cast.length > 0 && (
          <div className="mt-10">
            <h2 className="mb-3 text-lg font-semibold">Top cast</h2>
            <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
              {data.cast.slice(0, 12).map((c) => (
                <div key={c.id} className="w-24 shrink-0 text-center">
                  {c.profilePath ? (
                    <img src={imgUrl(c.profilePath, "w185")!} alt={c.name} className="h-24 w-24 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[var(--bg-card)] text-xl font-bold text-[var(--text-dim)]">
                      {c.name.charAt(0)}
                    </div>
                  )}
                  <p className="mt-2 truncate text-xs font-medium">{c.name}</p>
                  <p className="truncate text-[10px] text-[var(--text-dim)]">{c.character}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
