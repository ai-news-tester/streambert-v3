import { useEffect, useState } from "react";
import PlayerEmbed from "../components/PlayerEmbed";
import { useLibrary } from "../store/app";
import { usePlayer } from "../store/player";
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
  // Parse once: parseTarget() returns a fresh object each render, which would
  // re-run effects endlessly if any state ever lands in this component.
  const [target] = useState(parseTarget);

  useEffect(() => {
    setToken(getSavedToken());
    if (target?.sourceId) usePlayer.getState().setSource(target.sourceId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") window.close();
    };
    window.addEventListener("keydown", onKey);
    // Mark watched + progress when the popout closes (same 30s rule as the modal).
    const openedAt = Date.now();
    const onUnload = () => {
      if (!target) return;
      const lib = useLibrary.getState();
      const item = lib.toItem({ ...target, mediaType: target.type });
      if (target.type === "movie") {
        if (Date.now() - openedAt > 30_000) lib.markWatched(item);
      } else {
        lib.markWatched(item);
        lib.saveProgress(item, target.season, target.episode);
      }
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
function getSavedToken(): string {
  try {
    const s = JSON.parse(localStorage.getItem("sb3.settings") ?? "{}");
    return s.tmdbToken || __TMDB_TOKEN_DEFAULT__;
  } catch {
    return __TMDB_TOKEN_DEFAULT__;
  }
}
