import { useEffect, useState } from "react";
import { imgUrl } from "../lib/tmdb";
import type { MediaSummary } from "../lib/types";
import { useNav } from "../store/app";
import { usePlayer } from "../store/player";

export default function Hero({
  items,
  loading,
  error,
  onRetry,
}: {
  items: MediaSummary[];
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  const [i, setI] = useState(0);
  const push = useNav((s) => s.push);
  const open = usePlayer((s) => s.open);

  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % Math.min(items.length, 5)), 8000);
    return () => clearInterval(t);
  }, [items]);

  if (error) {
    return (
      <div className="mb-8 flex aspect-[16/7] w-full flex-col items-center justify-center gap-4 rounded-xl bg-[var(--bg-card)] px-7">
        <p className="text-sm text-[var(--text-dim)]">Could not reach TMDB — check your connection</p>
        {onRetry && (
          <button onClick={onRetry} className="accent-bg rounded-lg px-6 py-2 text-sm font-bold hover:opacity-90">
            Retry
          </button>
        )}
      </div>
    );
  }

  if (loading || !items.length) {
    return (
      <div className="mb-8 px-7 pt-6">
        <div className="aspect-[16/7] w-full animate-pulse rounded-xl bg-[var(--bg-card)]" />
      </div>
    );
  }

  const item = items[i % Math.min(items.length, 5)];
  const backdrop = imgUrl(item.backdropPath, "w1280");

  return (
    <section className="relative mb-8 h-[46vh] min-h-[340px] overflow-hidden">
      {backdrop && (
        <img
          key={item.id}
          src={backdrop}
          alt=""
          className="fade-in absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/40 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg)]/80 to-transparent" />

      <div className="absolute bottom-0 left-0 w-full max-w-xl p-8">
        <p className="mb-1 text-xs font-semibold uppercase tracking-widest accent-text">
          #{(i % Math.min(items.length, 5)) + 1} Trending · {item.mediaType === "tv" ? "TV Series" : "Movie"}
        </p>
        <h1 className="mb-2 text-4xl font-black leading-tight drop-shadow-lg">{item.title}</h1>
        <p className="mb-4 line-clamp-3 text-sm text-[var(--text-dim)]">{item.overview}</p>
        <div className="flex gap-3">
          <button
            onClick={() =>
              open({
                type: item.mediaType,
                id: item.id,
                title: item.title,
                backdropPath: item.backdropPath,
                posterPath: item.posterPath,
                year: item.year,
              })
            }
            className="accent-bg flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-bold hover:opacity-90"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
            Play
          </button>
          <button
            onClick={() => push({ name: item.mediaType, id: item.id } as never)}
            className="rounded-lg bg-white/10 px-6 py-2.5 text-sm font-semibold backdrop-blur hover:bg-white/20"
          >
            More info
          </button>
        </div>
      </div>

      <div className="absolute bottom-4 right-8 flex gap-1.5">
        {items.slice(0, 5).map((_, j) => (
          <button
            key={j}
            onClick={() => setI(j)}
            className={`h-1.5 rounded-full transition-all ${j === i % Math.min(items.length, 5) ? "accent-bg w-6" : "w-2 bg-white/30"}`}
          />
        ))}
      </div>
    </section>
  );
}
