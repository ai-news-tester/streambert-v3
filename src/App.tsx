import { useEffect, useMemo } from "react";
import { useNav, useSettings, api } from "./store/app";
import { setToken, setApiErrorHandlers } from "./lib/tmdb";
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
