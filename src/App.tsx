import { useEffect, useMemo } from "react";
import { useNav, useSettings, api } from "./store/app";
import { usePlayer } from "./store/player";
import { setToken, setApiErrorHandlers, setProxyPort } from "./lib/tmdb";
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
  const { settings, update } = useSettings();

  // Pick up the main-process TMDB fallback proxy port (edge pinning).
  useEffect(() => {
    void api()?.tmdb.getProxyPort().then((p) => p && setProxyPort(p));
  }, []);

  // Init TMDB token: user setting wins over build-time default.
  useEffect(() => {
    setToken(settings.tmdbToken || __TMDB_TOKEN_DEFAULT__);
    setApiErrorHandlers(
      () => {
        if (!useSettings.getState().settings.tmdbToken) {
          // baked token rejected → force setup
          update({ tmdbToken: "" });
        }
      },
      () => {
        /* unreachable banner handled inline by pages */
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.tmdbToken]);

  // Sync ad-block toggle to main process.
  useEffect(() => {
    void api()?.adblock.setEnabled(settings.adblockEnabled);
  }, [settings.adblockEnabled]);

  // Discord Rich Presence: watching <title> while the player is open.
  useEffect(() => {
    void api()?.rpc.setEnabled(settings.discordRpc);
  }, [settings.discordRpc]);

  const playing = usePlayer((s) => s.target);
  useEffect(() => {
    if (playing && settings.discordRpc) {
      void api()?.rpc.activity({
        details: playing.title,
        state:
          playing.type === "tv" && playing.season != null
            ? `S${playing.season}${playing.episode != null ? ` · E${playing.episode}` : ""}`
            : "Movie",
        startTimestamp: Math.floor(Date.now() / 1000),
      });
    } else {
      void api()?.rpc.activity(null);
    }
  }, [playing, settings.discordRpc]);

  // Keyboard shortcuts: Ctrl+F search, Alt+← back, Ctrl+1..4 sections.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
