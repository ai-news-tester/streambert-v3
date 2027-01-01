import { useEffect, useState } from "react";
import { useSettings, api } from "../store/app";
import { setToken, clearTmdbCache } from "../lib/tmdb";
import { PLAYER_SOURCES } from "../lib/sources";

declare const __APP_VERSION__: string;
declare const __GIT_HASH__: string;

const ACCENTS = ["#e50914", "#8b5cf6", "#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#14b8a6"];

export default function SettingsPage() {
  const { settings, update } = useSettings();
  const [blocked, setBlocked] = useState<number | null>(null);

  useEffect(() => {
    void api()?.adblock.getStats().then((s) => setBlocked(s.blocked));
    const off = api()?.adblock.onUpdate((s) => setBlocked(s.blocked));
    return () => off?.();
  }, []);

  return (
    <div className="fade-in mx-auto max-w-3xl px-7 py-8">
      <h1 className="mb-8 text-2xl font-black">Settings</h1>

      <Section title="Playback">
        <Row label="Default source" hint="Hoster used when you hit Play. Switch anytime inside the player.">
          <select
            value={settings.defaultSource}
            onChange={(e) => update({ defaultSource: e.target.value })}
            className="rounded-lg border border-white/15 bg-[var(--bg-raise)] px-3 py-2 text-sm outline-none"
          >
            {PLAYER_SOURCES.filter((s) => !s.async).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
                {s.note ? ` (${s.note})` : ""}
              </option>
            ))}
          </select>
        </Row>
        <Row
          label="Subtitle language"
          hint="2-letter code sent to hosters — VidSrc, Vidfast and Vidrift then auto-match subtitles from their subtitle databases (OpenSubtitles-style). Other sources pick subs inside their own player."
        >
          <input
            value={settings.subtitleLang}
            onChange={(e) => update({ subtitleLang: e.target.value.slice(0, 2).toLowerCase() })}
            className="w-16 rounded-lg border border-white/15 bg-[var(--bg-raise)] px-3 py-2 text-center text-sm outline-none focus:border-[var(--accent)]"
            placeholder="en"
          />
        </Row>
      </Section>

      <Section title="Appearance">
        <Row label="Accent color">
          <div className="flex gap-2">
            {ACCENTS.map((c) => (
              <button
                key={c}
                onClick={() => update({ accent: c })}
                className={`h-8 w-8 rounded-full transition-transform ${
                  settings.accent === c ? "scale-110 ring-2 ring-white/70" : "hover:scale-105"
                }`}
                style={{ background: c }}
                title={c}
              />
            ))}
          </div>
        </Row>
      </Section>

      <Section title="Privacy">
        <Row label="Ad-block" hint={blocked != null ? `${blocked.toLocaleString()} ads/trackers blocked this session` : "Blocks ads and trackers inside hoster embeds."}>
          <Toggle checked={settings.adblockEnabled} onChange={(v) => update({ adblockEnabled: v })} />
        </Row>
        <Row label="TMDB token" hint="v4 read token (eyJ…) or v3 API key (32 chars) from themoviedb.org → Settings → API. Stored locally only.">
          <TokenInput />
        </Row>
      </Section>

      <Section title="Integrations">
        <Row label="Discord Rich Presence" hint="Show what you're watching on your Discord profile. Connects only if Discord is running.">
          <Toggle checked={settings.discordRpc} onChange={(v) => update({ discordRpc: v })} />
        </Row>
      </Section>

      <Section title="Data">
        <Row label="Clear TMDB cache" hint="Details are cached for 10 minutes to save bandwidth.">
          <button
            onClick={() => clearTmdbCache()}
            className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20"
          >
            Clear
          </button>
        </Row>
        <Row label="Reset library" hint="Removes watchlist, watched and progress from this device.">
          <button
            onClick={() => {
              if (!confirm("Delete your entire library (watchlist, watched, progress)?")) return;
              ["sb3.watchlist", "sb3.watched", "sb3.progress"].forEach((k) => localStorage.removeItem(k));
              location.reload();
            }}
            className="rounded-lg bg-red-500/20 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/30"
          >
            Reset
          </button>
        </Row>
      </Section>

      <p className="mt-10 text-center text-xs text-[var(--text-dim)]">
        Streambert v{__APP_VERSION__} ({__GIT_HASH__}) · GPL-3.0 · rebuilt in TypeScript
      </p>
    </div>
  );
}

function TokenInput() {
  const { settings, update } = useSettings();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");

  if (!editing) {
    return (
      <button
        onClick={() => {
          setValue(settings.tmdbToken);
          setEditing(true);
        }}
        className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20"
      >
        {settings.tmdbToken ? "Change token" : "Add token"}
      </button>
    );
  }
  return (
    <div className="flex gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="eyJ… or 32-char v3 key"
        className="w-56 rounded-lg border border-white/15 bg-[var(--bg-raise)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
      />
      <button
        onClick={() => {
          const t = value.trim();
          // Empty input = clear the token (Setup reappears to reconfigure).
          setToken(t);
          update({ tmdbToken: t });
          setEditing(false);
        }}
        className="accent-bg rounded-lg px-3 py-2 text-xs font-bold"
      >
        Save
      </button>
      <button onClick={() => setEditing(false)} className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/20">
        Cancel
      </button>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-[var(--text-dim)]">{title}</h2>
      <div className="divide-y divide-white/5 rounded-xl bg-[var(--bg-raise)] px-5">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 py-4">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-[var(--text-dim)]">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 rounded-full transition-colors ${checked ? "accent-bg" : "bg-white/15"}`}
    >
      <span
        className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${checked ? "left-6" : "left-1"}`}
      />
    </button>
  );
}
