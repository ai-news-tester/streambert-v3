import { useEffect, useState } from "react";
import Hero from "../components/Hero";
import Row from "../components/Row";
import { trending, list } from "../lib/tmdb";
import type { MediaSummary } from "../lib/types";
import { useLibrary } from "../store/app";
import { useNav } from "../store/app";
import MediaCard from "../components/MediaCard";

export default function HomePage() {
  const [trend, setTrend] = useState<MediaSummary[]>([]);
  const [popularMovies, setPopularMovies] = useState<MediaSummary[]>([]);
  const [topTv, setTopTv] = useState<MediaSummary[]>([]);
  const [airing, setAiring] = useState<MediaSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const progress = useLibrary((s) => s.progress);
  const push = useNav((s) => s.push);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(false);
    Promise.all([
      trending("day").catch((e) => { console.error("TMDB load failed:", e); return null; }),
      list("movie", "popular").catch(() => null),
      list("tv", "top_rated").catch(() => null),
      list("tv", "on_the_air").catch(() => null),
    ]).then(([t, pm, tt, at]) => {
      if (!alive) return;
      // Every fetch failed — TMDB is unreachable.
      setError(!t && !pm && !tt && !at);
      setTrend(t ?? []);
      setPopularMovies(pm?.results ?? []);
      setTopTv(tt?.results ?? []);
      setAiring(at?.results ?? []);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const continueWatching = Object.entries(progress)
    .filter(([, p]) => p.updatedAt)
    .sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0))
    .slice(0, 12)
    .map(([, p]) => ({ ...p, genreIds: [], rating: 0, overview: "" }) as MediaSummary & { season?: number; episode?: number });

  return (
    <div className="fade-in pb-10">
      <Hero items={trend} loading={loading} error={error} onRetry={() => setReloadKey((k) => k + 1)} />

      {error && (
        <div className="px-7 py-16 text-center">
          <p className="mb-4 text-sm text-[var(--text-dim)]">Could not reach TMDB — check your connection</p>
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            className="accent-bg rounded-lg px-6 py-2 text-sm font-bold hover:opacity-90"
          >
            Retry
          </button>
        </div>
      )}

      {continueWatching.length > 0 && (
        <section className="mb-8 px-7">
          <h2 className="mb-3 text-lg font-semibold">Continue watching</h2>
          <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {continueWatching.map((p) => (
              <div key={`${p.mediaType}:${p.id}`} className="w-[168px]">
                <MediaCard item={p} />
                {p.season != null && (
                  <p className="mt-0.5 text-[10px] accent-text">
                    S{p.season}
                    {p.episode != null ? ` · E${p.episode}` : ""}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <Row
        title="Trending today"
        items={trend.slice(5, 20)}
        loading={loading}
        onSeeAll={() => push({ name: "search" })}
      />
      <Row title="Popular movies" items={popularMovies} loading={loading} />
      <Row title="Top rated TV" items={topTv} loading={loading} />
      <Row title="Now on air" items={airing} loading={loading} />
    </div>
  );
}
