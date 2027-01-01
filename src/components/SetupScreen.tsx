import { useState } from "react";
import { useSettings } from "../store/app";
import { setToken, testTmdbToken } from "../lib/tmdb";

export default function SetupScreen() {
  const { settings, update } = useSettings();
  const [value, setValue] = useState(settings.tmdbToken);
  const [testing, setTesting] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [failReason, setFailReason] = useState("");

  async function testAndSave() {
    const t = value.trim();
    setTesting("testing");
    setFailReason("");
    const r = await testTmdbToken(t);
    if (r.ok) {
      setToken(t);
      update({ tmdbToken: t });
      setTesting("ok");
    } else if (r.network) {
      setTesting("fail");
      setFailReason(
        "Cannot reach api.themoviedb.org, even through the fallback proxy. Your connection to TMDB is blocked or down — the token itself may be fine. Try a VPN or another network, or save anyway below.",
      );
    } else {
      setTesting("fail");
      setFailReason(`Token rejected by TMDB (HTTP ${r.status}). Get a fresh one at themoviedb.org → Settings → API.`);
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
          One-time setup. Paste either TMDB credential — the v4 <b>API Read Access Token</b> (starts with "eyJ") or
          the v3 <b>API Key</b> (32 characters). Both work; the v3 key travels in the URL, which is the most
          compatible option. Stored locally, never leaves your machine.
        </p>
        <textarea
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setTesting("idle");
          }}
          placeholder="v4 Read Access Token (eyJ…) or v3 API key (32 characters)"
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
          Guide: <span className="underline">themoviedb.org/settings/api</span> → "API Key (v3 auth)" or "API Read
          Access Token (v4 auth)"
        </p>
      </div>
    </div>
  );
}
