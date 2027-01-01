import { imgUrl } from "../lib/tmdb";
import type { MediaSummary } from "../lib/types";
import { useNav } from "../store/app";
import { useLibrary } from "../store/app";
import { usePlayer } from "../store/player";

interface Props {
  item: MediaSummary;
  width?: string;
}

export default function MediaCard({ item, width = "w-[168px]" }: Props) {
  const push = useNav((s) => s.push);
  const open = usePlayer((s) => s.open);
  const { watchlist, toggleWatchlist } = useLibrary();
  const inList = Boolean(watchlist[`${item.mediaType}:${item.id}`]);
  const img = imgUrl(item.posterPath, "w342");

  return (
    <div className={`group relative ${width} shrink-0`}>
      <button
        onClick={() => push({ name: item.mediaType, id: item.id } as never)}
        className="block w-full overflow-hidden rounded-lg bg-[var(--bg-card)] accent-ring"
      >
        {img ? (
          <img
            src={img}
            alt={item.title}
            loading="lazy"
            className="aspect-[2/3] w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex aspect-[2/3] w-full items-center justify-center p-3 text-center text-xs text-[var(--text-dim)]">
            {item.title}
          </div>
        )}
      </button>

      {/* hover play */}
      <button
        onClick={() =>
          open({
            type: item.mediaType,
            id: item.id,
            title: item.title,
            backdropPath: item.backdropPath,
            posterPath: item.posterPath,
            year: item.year,
            // Continue-watching rows carry resume position
            ...(item.mediaType === "tv"
              ? {
                  season: (item as MediaSummary & { season?: number }).season,
                  episode: (item as MediaSummary & { episode?: number }).episode,
                }
              : {}),
          })
        }
        className="absolute inset-0 hidden items-center justify-center bg-black/40 group-hover:flex"
        title={`Play ${item.title}`}
      >
        <span className="accent-bg flex h-12 w-12 items-center justify-center rounded-full shadow-lg">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
            <path d="M8 5.5v13l11-6.5z" />
          </svg>
        </span>
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          toggleWatchlist(
            useLibrary.getState().toItem({
              id: item.id,
              mediaType: item.mediaType,
              title: item.title,
              posterPath: item.posterPath,
              backdropPath: item.backdropPath,
              year: item.year,
            }),
          );
        }}
        className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold backdrop-blur ${
          inList ? "accent-bg text-white" : "bg-black/60 text-white/80 hover:bg-black/80"
        }`}
        title={inList ? "Remove from watchlist" : "Add to watchlist"}
      >
        {inList ? "✓" : "+"}
      </button>

      <div className="mt-1.5 px-0.5">
        <p className="truncate text-[13px] font-medium">{item.title}</p>
        <p className="text-[11px] text-[var(--text-dim)]">
          {item.year ?? "—"}
          {item.rating > 0 && <> · ★ {item.rating.toFixed(1)}</>}
          <span className="ml-1 uppercase opacity-60">{item.mediaType === "tv" ? "TV" : ""}</span>
        </p>
      </div>
    </div>
  );
}
