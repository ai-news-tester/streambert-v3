import { useEffect, useState } from "react";
import { useNav, api } from "../store/app";
import { usePlayer } from "../store/player";

const NAV = [
  { name: "home", label: "Home", icon: "M3 10.5 12 3l9 7.5M5 9.5V21h5v-6h4v6h5V9.5" },
  { name: "search", label: "Search", icon: "M10.5 3a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15Zm5.6 13.1L21 21" },
  { name: "library", label: "Library", icon: "M4 4h4v16H4zM10 4h4v16h-4zM17 4.5 20.5 19l-3.8 1L13.2 5.5z" },
  { name: "settings", label: "Settings", icon: "M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm8 3.5c0 .6-.05 1.1-.15 1.65l2 1.55-2 3.45-2.35-.95c-.85.7-1.8 1.25-2.85 1.6L14.25 21h-4l-.4-2.7a7.6 7.6 0 0 1-2.85-1.6l-2.35.95-2-3.45 2-1.55A8.5 8.5 0 0 1 4.5 12c0-.6.05-1.1.15-1.65l-2-1.55 2-3.45 2.35.95c.85-.7 1.8-1.25 2.85-1.6L10.25 3h4l.4 2.7c1.05.35 2 .9 2.85 1.6l2.35-.95 2 3.45-2 1.55c.1.55.15 1.05.15 1.65Z" },
] as const;

export default function Sidebar() {
  const current = useNav((s) => s.current);
  const { push, back, canBack, home } = useNav();
  const playing = usePlayer((s) => s.target);
  const [blocked, setBlocked] = useState<number | null>(null);

  useEffect(() => {
    void api()?.adblock.getStats().then((s) => setBlocked(s.blocked));
    return api()?.adblock.onUpdate((s) => setBlocked(s.blocked));
  }, []);

  return (
    <nav className="flex w-16 flex-col items-center gap-1 border-r border-white/5 bg-[var(--bg-raise)] py-4">
      <button
        onClick={home}
        className="accent-text mb-4 flex h-10 w-10 items-center justify-center text-xl font-black"
        title="Streambert"
      >
        S
      </button>

      {canBack() && (
        <button
          onClick={back}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-dim)] hover:bg-white/5 hover:text-white"
          title="Back"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 18 9 12l6-6" />
          </svg>
        </button>
      )}

      {NAV.map(({ name, label, icon }) => {
        const active = current.name === name;
        return (
          <button
            key={name}
            onClick={() => push({ name } as never)}
            title={label}
            className={`group relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
              active ? "accent-text" : "text-[var(--text-dim)] hover:bg-white/5 hover:text-white"
            }`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d={icon} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {active && <span className="accent-bg absolute -left-2 h-5 w-1 rounded-full" />}
          </button>
        );
      })}

      <div className="flex-1" />

      {playing && (
        <div className="accent-text mb-2 h-2 w-2 animate-pulse rounded-full" title="Playing" />
      )}
      {blocked !== null && (
        <span
          className="mb-1 text-center text-[9px] leading-tight text-[var(--text-dim)]"
          title="Ads/trackers blocked this session"
        >
          {blocked}
          <br />
          🛡
        </span>
      )}
    </nav>
  );
}
