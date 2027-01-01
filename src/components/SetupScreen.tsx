import { useState } from "react";
import { useSettings } from "../store/app";
import { setToken } from "../lib/tmdb";

export default function SetupScreen() {
  const { settings, update } = useSettings();
  const [value, setValue] = useState(settings.tmdbToken);
  const [testing, setTesting] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [failReason, setFailReason] = useState("");

  async function testAndSave() {
    const t = value.trim();
    setTesting("testing");
    setFailReason("");
    try {
      const res = await fetch("https://api.themoviedb.org/3/configuration", {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (res.ok) {
        setToken(t);
        update({ tmdbToken: t });
        setTesting("ok");
      } else if (res.status === 401 || res.status === 403) {
        setTesting("fail");
        setFailReason(`Token rejected by TMDB (HTTP ${res.status}). Get a fresh one at themoviedb.org → Settings → API.`);
      } else {
        setTesting("fail");
        setFailReason(`TMDB answered with HTTP ${res.status}.`);
      }
    } catch (e) {
      setTesting("fail");
      setFailReason(
        `Cannot reach api.themoviedb.org (${e instanceof Error ? e.message : "network error"}). Your connection to TMDB is blocked or down — the token itself may be fine. Try a VPN or another network, or save anyway below.`,
      );
    }
  }

  function saveAnyway() {
    const t = value.trim();
    setToken(t);
    update({ tmdbToken: t });
  }

  return (
    <div className="flex h-full items-center justify-center">
      <div className="w-full max-w-md p-8">
        <h1 className="accent-text mb-1 text-4xl font-black">Streambert</h1>
        <p className="mb-8 text-sm text-[var(--text-dim)]">
          One-time setup. Paste your free TMDB API Read Access Token — it's stored locally and never leaves your
          machine.
        </p>
        <textarea
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setTesting("idle");
          }}
          placeholder="eyJhbGciOiJIUzI1NiJ9…"
          rows={4}
          className="w-full resize-none rounded-lg border border-white/10 bg-[var(--bg-card)] p-3 font-mono text-xs outline-none focus:border-[var(--accent)]"
        />
        <button
          onClick={testAndSave}
          disabled={value.trim().length < 20 || testing === "testing"}
          className="accent-bg mt-4 w-full rounded-lg py-2.5 text-sm font-bold disabled:opacity-40"
        >
          {testing === "testing" ? "Testing…" : testing === "ok" ? "Saved ✓" : "Connect"}
        </button>
        {testing === "fail" && (
          <p className="mt-2 text-center text-xs text-red-400">{failReason}</p>
        )}
        {testing === "fail" && failReason.includes("Cannot reach") && (
          <button onClick={saveAnyway} className="mt-3 w-full rounded-lg bg-white/10 py-2.5 text-sm font-semibold hover:bg-white/20">
            Save token anyway (test again later from Settings)
          </button>
        )}
        <p className="mt-6 text-center text-xs text-[var(--text-dim)]">
          Guide: <span className="underline">themoviedb.org/settings/api</span> → "API Read Access Token"
        </p>
      </div>
    </div>
  );
}
