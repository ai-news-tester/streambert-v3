import { useEffect, useMemo } from "react";
import { useNav, useSettings, api } from "./store/app";
import { usePlayer } from "./store/player";
import { setToken, setProxyPort } from "./lib/tmdb";
import { getSource } from "./lib/sources";
import Sidebar from "./components/Sidebar";
import SetupScreen from "./components/SetupScreen";
import HomePage from "./pages/HomePage";
import SearchPage from "./pages/SearchPage";
import DetailPage from "./pages/DetailPage";
import LibraryPage from "./pages/LibraryPage";
import SettingsPage from "./pages/SettingsPage";
import PlayerHost from "./components/PlayerHost";

export type { View } from "./store/app";

declare const __TMDB_TOKEN_DEFAULT__: string;

export default function App() {
  const current = useNav((s) => s.current);
  const { settings } = useSettings();

  // Pick up the main-process TMDB fallback proxy port (edge pinning).
  useEffect(() => {
    void api()?.tmdb.getProxyPort().then((p) => p && setProxyPort(p));
  }, []);

  // Sync ad-block toggle to main process.
  useEffect(() => {
    void api()?.adblock.setEnabled(settings.adblockEnabled);
  }, [settings.adblockEnabled]);

  // Discord Rich Presence: watching <title> while the player is open.
  useEffect(() => {
    void api()?.rpc.setEnabled(settings.discordRpc);
  }, [settings.discordRpc]);

  const playing = usePlayer((s) => s.target);
  const playingSource = usePlayer((s) => s.sourceId);
  useEffect(() => {
    if (playing && settings.discordRpc) {
      void api()?.rpc.activity({
        // type 3 = WATCHING: Discord shows "Watching <title>" instead of "Playing"
        type: 3,
        details: playing.title,
        state:
          playing.type === "tv" && playing.season != null
            ? `S${playing.season}${playing.episode != null ? ` · E${playing.episode}` : ""} · ${getSource(playingSource ?? settings.defaultSource).label}`
            : getSource(playingSource ?? settings.defaultSource).label,
        startTimestamp: Math.floor(Date.now() / 1000),
      });
    } else {
      void api()?.rpc.activity(null);
    }
  }, [playing, playingSource, settings.discordRpc, settings.defaultSource]);

  // Keyboard shortcuts: Ctrl+F search, Alt+← back, Ctrl+1..4 sections.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Never hijack keys while the user is typing in a field.
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const nav = useNav.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        nav.push({ name: "search" });
      } else if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        nav.back();
      } else if ((e.ctrlKey || e.metaKey) && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        const views = [
          { name: "home" as const },
          { name: "search" as const },
          { name: "library" as const },
          { name: "settings" as const },
        ];
        nav.push(views[Number(e.key) - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const page = useMemo(() => {
    switch (current.name) {
      case "home":
        return <HomePage />;
      case "search":
        return <SearchPage initialQuery={current.query ?? ""} />;
      case "movie":
        return <DetailPage key={`m${current.id}`} type="movie" id={current.id} />;
      case "tv":
        return <DetailPage key={`t${current.id}`} type="tv" id={current.id} />;
      case "library":
        return <LibraryPage />;
      case "settings":
        return <SettingsPage />;
    }
  }, [current]);

  const hasToken = Boolean(settings.tmdbToken) || __TMDB_TOKEN_DEFAULT__.length > 20;

  if (!hasToken) return <SetupScreen />;

  return (
    <div
      className="flex h-full"
      style={{ ["--accent" as string]: settings.accent }}
    >
      <Sidebar />
      <main className="relative flex-1 overflow-y-auto" data-view={current.name}>
        {page}
      </main>
      <PlayerHost />
    </div>
  );
}
