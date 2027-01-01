import { useEffect } from "react";
import PlayerEmbed from "../components/PlayerEmbed";
import { useLibrary } from "../store/app";
import { setToken } from "../lib/tmdb";
import type { PlayTarget } from "../store/player";

declare const __TMDB_TOKEN_DEFAULT__: string;

// ── Popout player window ──────────────────────────────────────────────────────
// Receives the play target via query string (d=<json>), mirrors library
// progress into the shared localStorage, closes itself on Esc.

function parseTarget(): PlayTarget | null {
  try {
    const d = new URLSearchParams(location.search).get("d");
    if (!d) return null;
    return JSON.parse(d) as PlayTarget;
  } catch {
    return null;
  }
}

export default function PopoutApp() {
  const target = parseTarget();

  useEffect(() => {
    setToken(useLibraryTokenHack());
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") window.close();
    };
    window.addEventListener("keydown", onKey);
    // Mark watched + progress when the popout closes.
    const onUnload = () => {
      if (!target) return;
      const lib = useLibrary.getState();
      lib.markWatched(lib.toItem({ ...target, mediaType: target.type }));
      if (target.type === "tv") lib.saveProgress(lib.toItem({ ...target, mediaType: target.type }), target.season, target.episode);
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [target]);

  if (!target)
    return (
      <div className="flex h-full items-center justify-center text-sm text-[var(--text-dim)]">
        No playback target. Close this window and press Play again.
      </div>
    );

  return <PlayerEmbed target={target} onClose={() => window.close()} />;
}

// localStorage is shared with the main window (same partition) — pull the
// user's token override if they set one in Settings.
function useLibraryTokenHack(): string {
  try {
    const s = JSON.parse(localStorage.getItem("sb3.settings") ?? "{}");
    return s.tmdbToken || __TMDB_TOKEN_DEFAULT__;
  } catch {
    return __TMDB_TOKEN_DEFAULT__;
  }
}
