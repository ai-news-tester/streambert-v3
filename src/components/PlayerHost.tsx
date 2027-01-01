import { useEffect } from "react";
import PlayerEmbed from "./PlayerEmbed";
import { usePlayer } from "../store/player";
import { useLibrary, useNav, api } from "../store/app";
import type { Episode } from "../lib/types";

// ── Player host ───────────────────────────────────────────────────────────────
// Fullscreen modal in the main window. Delegates playback to PlayerEmbed.

export default function PlayerHost() {
  const target = usePlayer((s) => s.target);
  if (!target) return null;
  return <PlayerModal key={`${target.type}:${target.id}:${target.season ?? ""}:${target.episode ?? ""}`} />;
}

function PlayerModal() {
  const target = usePlayer((s) => s.target)!;
  const close = usePlayer((s) => s.close);
  const open = usePlayer((s) => s.open);
  const { markWatched, saveProgress, toItem } = useLibrary();

  // Persist progress + mark watched on close/unmount. Movies only count as
  // watched if the player was open for a meaningful amount of time.
  useEffect(() => {
    const item = toItem({ ...target, mediaType: target.type });
    const openedAt = Date.now();
    return () => {
      if (target.type === "movie") {
        if (Date.now() - openedAt > 30_000) markWatched(item);
      } else {
        markWatched(item);
        saveProgress(item, target.season, target.episode);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function popout() {
    // Drop the episode list — the popout doesn't offer next-episode. Keep the
    // user's chosen source.
    void api()?.popout.open({ ...target, episodes: undefined, sourceId: usePlayer.getState().sourceId ?? undefined });
    // popout persists its own progress on close
    close();
  }

  function next(ep: Episode) {
    open({
      ...target,
      episode: ep.episodeNumber,
      title: `${target.title.split(" — ")[0]} — S${ep.seasonNumber} E${ep.episodeNumber} · ${ep.name}`,
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur">
      <PlayerEmbed
        target={target}
        onClose={close}
        onMenu={() => {
          close();
          useNav.getState().home();
        }}
        onNext={next}
      />
      <button
        onClick={popout}
        className="absolute bottom-4 right-5 z-10 flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold backdrop-blur hover:bg-white/20"
        title="Move playback to a separate window"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="4" width="20" height="14" rx="2" />
          <rect x="12" y="12" width="9" height="7" rx="1" fill="currentColor" stroke="none" />
        </svg>
        Popout
      </button>
    </div>
  );
}
