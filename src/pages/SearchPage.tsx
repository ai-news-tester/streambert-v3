import { useEffect, useRef, useState } from "react";
import MediaCard from "../components/MediaCard";
import { search } from "../lib/tmdb";
import type { MediaSummary } from "../lib/types";

export default function SearchPage({ initialQuery = "" }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<MediaSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setLoading(false);
      setResults([]);
      setTotal(0);
      return;
    }
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      search(q)
        .then((r) => {
          if (!alive) return;
          setResults(r.results);
          setTotal(r.totalResults);
        })
        .catch(() => {
          if (!alive) return;
          setResults([]);
          setTotal(0);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 350);
    return () => {
      clearTimeout(t);
      alive = false;
    };
  }, [query]);

  return (
    <div className="fade-in mx-auto max-w-6xl px-7 py-8">
      <div className="mb-6 flex items-center gap-3 border-b border-white/10 pb-3">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[var(--text-dim)]">
          <path d="M10.5 3a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15Zm5.6 13.1L21 21" strokeLinecap="round" />
        </svg>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search movies and TV shows…"
          className="w-full bg-transparent text-2xl font-semibold outline-none placeholder:text-[var(--text-dim)]/50"
        />
        {loading && <span className="accent-text animate-pulse text-sm">…</span>}
      </div>

      {total > 0 && (
        <p className="mb-4 text-xs text-[var(--text-dim)]">
          {total.toLocaleString()} results for “{query.trim()}”
        </p>
      )}

      <div className="flex flex-wrap gap-4">
        {results.map((r) => (
          <MediaCard key={`${r.mediaType}:${r.id}`} item={r} />
        ))}
      </div>

      {!loading && query.trim().length >= 2 && !results.length && (
        <p className="mt-16 text-center text-[var(--text-dim)]">Nothing found. Try a different title.</p>
      )}
      {query.trim().length < 2 && (
        <p className="mt-16 text-center text-[var(--text-dim)]">Type at least 2 characters.</p>
      )}
    </div>
  );
}
