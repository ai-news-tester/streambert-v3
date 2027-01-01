import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/global.css";
import { setToken } from "./lib/tmdb";
import { useSettings } from "./store/app";

// Init TMDB token BEFORE any component can fetch (child effects run first).
declare const __TMDB_TOKEN_DEFAULT__: string;
setToken(useSettings.getState().settings.tmdbToken || __TMDB_TOKEN_DEFAULT__);

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
