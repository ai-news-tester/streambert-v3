import { useLibrary, useNav } from "../store/app";
import { usePlayer } from "../store/player";
import { imgUrl } from "../lib/tmdb";

type Tab = "watchlist" | "watched" | "progress";

export default function LibraryPage() {
  const { watchlist, watched, progress, toggleWatchlist } = useLibrary();
  const push = useNav((s) => s.push);
  const open = usePlayer((s) => s.open);

  const tabs: [Tab, string, number][] = [
    ["watchlist", "Watchlist", Object.keys(watchlist).length],
    ["progress", "In progress", Object.keys(progress).length],
    ["watched", "Watched", Object.keys(watched).length],
  ];

  const map = useLibrary.getState();

  return (
    <div className="fade-in mx-auto max-w-6xl px-7 py-8">
      <h1 className="mb-6 text-2xl font-black">Library</h1>

      <div className="mb-6 flex gap-2">
        {(["watchlist", "progress", "watched"] as Tab[]).map(() => null)}
        {tabs.map(([id, label, count]) => (
          <TabButton key={id} id={id} label={label} count={count} />
        ))}
      </div>

      <LibraryGrid
        tab={useLibraryTab((s) => s.tab)}
        items={{
          watchlist: Object.values(watchlist),
          watched: Object.values(watched),
          progress: Object.values(progress).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
        }}
        onOpen={(item) =>
          open({
            type: item.mediaType,
            id: item.id,
            title: item.title,
            backdropPath: item.backdropPath,
            posterPath: item.posterPath,
            year: item.year,
            season: item.season,
            episode: item.episode,
          })
        }
        onOpenInfo={(item) => push({ name: item.mediaType, id: item.id } as never)}
        onRemove={(item) => toggleWatchlist(item)}
        getItem={() => map.toItem}
      />
    </div>
  );
}

import { create } from "zustand";

interface TabState {
  tab: Tab;
  set: (t: Tab) => void;
}
const useLibraryTab = create<TabState>((set) => ({ tab: "watchlist", set: (tab) => set({ tab }) }));

function TabButton({ id, label, count }: { id: Tab; label: string; count: number }) {
  const tab = useLibraryTab((s) => s.tab);
  const setTab = useLibraryTab((s) => s.set);
  return (
    <button
      onClick={() => setTab(id)}
      className={`rounded-lg px-4 py-2 text-sm font-semibold ${
        tab === id ? "accent-bg" : "bg-white/8 text-[var(--text-dim)] hover:bg-white/15"
      }`}
    >
      {label} <span className="ml-1 opacity-60">{count}</span>
    </button>
  );
}

function LibraryGrid({
  tab,
  items,
  onOpen,
  onOpenInfo,
  onRemove,
}: {
  tab: Tab;
  items: Record<Tab, import("../store/app").LibraryItem[]>;
  onOpen: (item: import("../store/app").LibraryItem) => void;
  onOpenInfo: (item: import("../store/app").LibraryItem) => void;
  onRemove: (item: import("../store/app").LibraryItem) => void;
  getItem: unknown;
}) {
  const list = items[tab];
  if (!list.length)
    return (
      <p className="mt-20 text-center text-[var(--text-dim)]">
        {tab === "watchlist"
          ? "Your watchlist is empty. Add anything with the + button."
          : tab === "progress"
            ? "Nothing in progress. Start watching something!"
            : "Nothing marked watched yet."}
      </p>
    );

  return (
    <div className="flex flex-wrap gap-4">
      {list.map((item) => {
        const img = imgUrl(item.posterPath, "w342");
        return (
          <div key={`${item.mediaType}:${item.id}`} className="group relative w-[168px]">
            <button onClick={() => onOpen(item)} className="block w-full overflow-hidden rounded-lg accent-ring">
              {img ? (
                <img src={img} alt={item.title} className="aspect-[2/3] w-full object-cover transition-transform group-hover:scale-[1.03]" />
              ) : (
                <div className="flex aspect-[2/3] w-full items-center justify-center bg-[var(--bg-card)] p-3 text-center text-xs text-[var(--text-dim)]">
                  {item.title}
                </div>
              )}
            </button>
            <div className="mt-1.5 flex items-baseline justify-between gap-1 px-0.5">
              <button onClick={() => onOpenInfo(item)} className="min-w-0 truncate text-left text-[13px] font-medium hover:underline">
                {item.title}
              </button>
              <span className="shrink-0 text-[11px] text-[var(--text-dim)]">{item.year ?? ""}</span>
            </div>
            {item.season != null && (
              <p className="px-0.5 text-[10px] accent-text">
                S{item.season}
                {item.episode != null ? ` · E${item.episode}` : ""}
              </p>
            )}
            {tab === "watchlist" && (
              <button
                onClick={() => onRemove(item)}
                className="absolute right-1.5 top-1.5 hidden h-7 w-7 items-center justify-center rounded-full bg-black/70 text-sm hover:bg-black/90 group-hover:flex"
                title="Remove"
              >
                ✕
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
