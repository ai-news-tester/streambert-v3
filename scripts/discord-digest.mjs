// ── Daily "new content" digest → Discord webhook ──────────────────────────────
// Runs from .github/workflows/daily.yml. Uses TMDB release data (what lands on
// the hoster sources within hours of release) and posts one embed per category:
// new movies in theatres, new episodes airing today, trending this week.
// Env: TMDB_TOKEN (v4 Bearer), DISCORD_WEBHOOK_URL.

const TMDB = "https://api.themoviedb.org/3";
const token = process.env.TMDB_TOKEN;
const webhook = process.env.DISCORD_WEBHOOK_URL;
if (!token || !webhook) {
  console.error("missing TMDB_TOKEN or DISCORD_WEBHOOK_URL");
  process.exit(1);
}

const headers = { Authorization: `Bearer ${token}`, accept: "application/json" };

async function tmdb(path, params = {}) {
  const qs = new URLSearchParams({ language: "en-US", ...params });
  const res = await fetch(`${TMDB}${path}?${qs}`, { headers });
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`);
  return res.json();
}

const IMG = (p, size = "w342") => (p ? `https://image.tmdb.org/t/p/${size}${p}` : null);
const today = () => new Date().toISOString().slice(0, 10);

function movieField(m) {
  return {
    name: `🎬 ${m.title} (${(m.release_date || "?").slice(0, 4)})`,
    value: `${m.overview ? m.overview.slice(0, 180) + (m.overview.length > 180 ? "…" : "") : "No description."}\n⭐ ${m.vote_average?.toFixed(1) ?? "?"} · TMDB #${m.id}`,
  };
}

function showField(s, dateEpisode) {
  const ep = dateEpisode ? ` — new episode today` : "";
  return {
    name: `📺 ${s.name}${ep}`,
    value: `${s.overview ? s.overview.slice(0, 180) + (s.overview.length > 180 ? "…" : "") : "No description."}\n⭐ ${s.vote_average?.toFixed(1) ?? "?"} · TMDB #${s.id}`,
  };
}

async function main() {
  const day = today();

  // Movies in theatres right now, most popular first.
  const nowPlaying = await tmdb("/movie/now_playing", { page: 1 });
  // Shows with episodes airing today, most popular first.
  const airingToday = await tmdb("/tv/airing_today", { page: 1 });
  const trending = await tmdb("/trending/all/week");

  const movies = nowPlaying.results
    .filter((m) => m.release_date && m.release_date <= day)
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, 5);
  const shows = airingToday.results
    .filter((s) => !s.first_air_date || s.first_air_date <= day)
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, 5);
  const trend = trending.results.slice(0, 5);

  if (!movies.length && !shows.length) {
    console.log("nothing new today — skipping post");
    return;
  }

  const embeds = [];
  if (movies.length) {
    embeds.push({
      title: "🎬 New movies",
      color: 0xe50914,
      fields: movies.map(movieField),
      footer: { text: "Available on Streambert sources within hours of release" },
    });
  }
  if (shows.length) {
    embeds.push({
      title: "📺 New episodes today",
      color: 0x5865f2,
      fields: shows.map((s) => showField(s, true)),
    });
  }
  if (trend.length) {
    embeds.push({
      title: "🔥 Trending this week",
      color: 0xf5c518,
      fields: trend.slice(0, 4).map((t) => ({
        name: `${t.media_type === "movie" ? "🎬" : "📺"} ${t.title || t.name}`,
        value: `⭐ ${t.vote_average?.toFixed(1) ?? "?"} · TMDB #${t.id}`,
      })),
    });
  }

  const payload = {
    username: "Streambert",
    content: "🍿 **What's new today** — fresh movies and episodes on the sources:",
    embeds,
  };

  const res = await fetch(webhook, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.error(`webhook POST failed: ${res.status} ${await res.text()}`);
    process.exit(1);
  }
  console.log("digest posted:", embeds.length, "embeds");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
