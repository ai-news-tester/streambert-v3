// ── Streambert TV — vanilla app shell with D-pad navigation ──────────────────
(function () {
  "use strict";
  const T = window.StreambertTMDB;
  const SRC = window.StreambertSources;
  const app = document.getElementById("app");

  // ── tiny state ──
  let view = "boot"; // boot | home | search | detail | player | settings
  let settings = { sourceId: "vidfast", subtitleLang: "en" };
  try { Object.assign(settings, JSON.parse(localStorage.getItem("sb3.tv.settings") || "{}")); } catch (e) {}
  const saveSettings = () => localStorage.setItem("sb3.tv.settings", JSON.stringify(settings));

  let stack = []; // view history for the Back key
  let current = null; // per-view context (e.g. detail id)

  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (msg, ms) => {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add("hidden"), ms || 2600);
  };

  // ── spatial navigation for the D-pad ──
  function focusables() {
    return [...app.querySelectorAll("button,select,input,[tabindex]:not([tabindex='-1'])")].filter(
      (el) => el.offsetParent !== null
    );
  }
  function focusFirst() {
    const f = focusables()[0];
    if (f) f.focus();
  }
  function moveFocus(dir) {
    const list = focusables();
    if (!list.length) return;
    const cur = document.activeElement;
    if (!cur || !list.includes(cur)) return focusFirst();
    const r = cur.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bestD = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const dx = bx - cx, dy = by - cy;
      let ok = false, dist = 0;
      if (dir === "left") { ok = dx < 0 && Math.abs(dy) < Math.max(b.height, r.height) * 1.2; dist = -dx + Math.abs(dy) * 3; }
      if (dir === "right") { ok = dx > 0 && Math.abs(dy) < Math.max(b.height, r.height) * 1.2; dist = dx + Math.abs(dy) * 3; }
      if (dir === "up") { ok = dy < 0; dist = -dy + Math.abs(dx) * 3; }
      if (dir === "down") { ok = dy > 0; dist = dy + Math.abs(dx) * 3; }
      if (ok && dist < bestD) { bestD = dist; best = el; }
    }
    if (best) {
      best.focus();
      best.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  // ── keyboard / remote ──
  // Tizen remote: arrows 37-40, Enter 13, Back/Return 10009, Play 415, etc.
  window.addEventListener("keydown", (e) => {
    const k = e.key;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(k)) {
      e.preventDefault();
      moveFocus(k.replace("Arrow", "").toLowerCase());
      return;
    }
    if (k === "Enter") return; // native activation on focused control
    if (k === "GoBack" || e.keyCode === 10009 || k === "BrowserBack") {
      e.preventDefault();
      goBack();
      return;
    }
  });

  function goBack() {
    if (view === "player") { closePlayer(); return; }
    if (view === "settings" || view === "search" || view === "detail") {
      const prev = stack.pop();
      if (prev) render(prev.name, prev.ctx, true);
      else render("home", null, true);
      return;
    }
    // on home: ask to exit (Tizen convention)
    if (window.tizen && window.tizen.application) {
      try { window.tizen.application.getCurrentApplication().exit(); } catch (e) {}
    } else toast("Press again from the TV home key to exit");
  }

  // ── render helpers ──
  function setHTML(html) {
    app.innerHTML = html;
  }
  function topbar(title) {
    return `<div class="topbar"><h1>${esc(title)}</h1><div class="spacer"></div>
      <button data-nav="home">Home</button><button data-nav="search">Search</button>
      <button data-nav="settings">Settings</button></div>`;
  }
  function card(item) {
    const type = item.media_type || (item.title ? "movie" : "tv");
    const img = T.imgUrl(item.poster_path, "w342");
    return `<div class="card" tabindex="0" data-type="${type}" data-id="${item.id}">
      ${img ? `<img src="${img}" alt=""/>` : `<div class="noimg">${esc(item.title || item.name)}</div>`}
      <div class="t">${esc(item.title || item.name)}</div>
      <div class="y">${esc((item.release_date || item.first_air_date || "").slice(0, 4))} ⭐ ${(item.vote_average || 0).toFixed(1)}</div>
    </div>`;
  }

  // ── views ──
  async function render(name, ctx, back) {
    if (!back && view !== "player") stack.push({ name: view, ctx: current });
    view = name;
    current = ctx || null;

    if (name === "boot") return renderBoot();
    if (name === "settings") return renderSettings();
    if (name === "search") return renderSearch();
    if (name === "detail") return renderDetail(ctx.type, ctx.id);
    return renderHome();
  }

  function renderBoot() {
    setHTML(`<div class="view"><div class="scroll"><h1>Streambert</h1>
      <p class="dim">Starting…</p></div></div>`);
    if (!T.hasToken()) return renderSettings();
    render("home", null, true);
  }

  async function renderHome() {
    setHTML(`${topbar("Streambert")}<div class="scroll" id="rows"><p class="dim">Loading…</p></div>`);
    const rows = document.getElementById("rows");
    try {
      const [trending, movies, shows] = await Promise.all([
        T.get("/trending/all/week"),
        T.get("/movie/popular"),
        T.get("/tv/popular"),
      ]);
      const section = (title, items) =>
        items && items.length
          ? `<h2>${esc(title)}</h2><div class="row">${items.map(card).join("")}</div>`
          : "";
      rows.innerHTML =
        section("Trending this week", trending.results) +
        section("Popular movies", movies.results) +
        section("Popular shows", shows.results);
      focusFirst();
    } catch (e) {
      rows.innerHTML = `<h2>Could not reach TMDB</h2><p class="dim">${esc(e.message)}</p>
        <p style="margin-top:20px"><button class="accent" data-retry>Retry</button>
        <button data-nav="settings">Settings</button></p>`;
    }
  }

  let searchTimer = null;
  function renderSearch() {
    setHTML(`${topbar("Search")}<div class="scroll">
      <input type="text" id="q" placeholder="Type with the TV keyboard (OK opens it)…"/>
      <div id="results"></div></div>`);
    const input = document.getElementById("q");
    const results = document.getElementById("results");
    input.addEventListener("input", () => {
      clearTimeout(searchTimer);
      const q = input.value.trim();
      if (q.length < 2) { results.innerHTML = ""; return; }
      searchTimer = setTimeout(async () => {
        try {
          const r = await T.get("/search/multi", { query: q, page: 1 });
          const items = (r.results || []).filter((x) => x.media_type === "movie" || x.media_type === "tv");
          results.innerHTML = `<div class="grid" style="margin-top:24px">${items.map(card).join("") || '<p class="dim">Nothing found.</p>'}</div>`;
        } catch (e) {
          results.innerHTML = `<p class="dim">Search failed: ${esc(e.message)}</p>`;
        }
      }, 400);
    });
    focusFirst();
    setTimeout(() => input.focus(), 50);
  }

  function renderSettings() {
    setHTML(`${topbar("Settings")}<div class="scroll">
      <h2>TMDB token</h2>
      <p class="dim">Streambert ${T.hasToken() ? "has a token configured." : "needs a TMDB API Read Access Token (v4, starts with eyJ)."}</p>
      <p style="margin:14px 0"><input type="text" id="tok" placeholder="eyJ…" style="width:1100px"/></p>
      <p><button class="accent" id="saveTok">Save token</button></p>
      <h2>Default source</h2>
      <p><select id="src">${SRC.all().map((s) => `<option value="${s.id}" ${s.id === settings.sourceId ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select></p>
      <h2>Subtitle language</h2>
      <p class="dim">2-letter code sent to players that support it.</p>
      <p style="margin:14px 0"><input type="text" id="sub" value="${esc(settings.subtitleLang)}" maxlength="2" style="width:120px"/></p>
      <p><button id="saveOther">Save</button></p>
    </div>`);
    document.getElementById("saveTok").addEventListener("click", () => {
      const v = document.getElementById("tok").value.trim();
      if (v) { T.setToken(v); toast("Token saved"); render("home", null, true); }
      else toast("Paste the eyJ… token first");
    });
    document.getElementById("saveOther").addEventListener("click", () => {
      settings.sourceId = document.getElementById("src").value;
      settings.subtitleLang = document.getElementById("sub").value.trim().toLowerCase();
      saveSettings();
      toast("Saved");
    });
    focusFirst();
  }

  async function renderDetail(type, id) {
    setHTML(`${topbar(type === "movie" ? "Movie" : "Series")}<div class="scroll"><p class="dim">Loading…</p></div>`);
    const root = app.querySelector(".scroll");
    try {
      const d = await T.get(`/${type}/${id}`, { append_to_response: "external_ids" });
      const imdbId = d.external_ids ? d.external_ids.imdb_id : null;
      const seasons = (d.seasons || []).filter((s) => s.season_number > 0);
      const backdrop = T.imgUrl(d.backdrop_path, "w780");

      root.innerHTML = `
        <div class="detail-hero">
          <img src="${T.imgUrl(d.poster_path, "w342") || ""}" alt=""/>
          <div class="detail-info">
            <h1>${esc(d.title || d.name)}</h1>
            <div class="meta">${esc((d.release_date || d.first_air_date || "").slice(0, 4))} · ⭐ ${(d.vote_average || 0).toFixed(1)} · ${esc((d.genres || []).map((g) => g.name).join(", "))}</div>
            <p>${esc(d.overview || "No description.")}</p>
            <div class="actions">
              ${type === "movie" ? `<button class="accent" id="play" tabindex="0">▶ Play movie</button>` : ""}
              <button id="changeSrc">Source: ${esc(SRC.get(settings.sourceId).label)}</button>
            </div>
            ${type === "tv" ? `<h2>Seasons</h2><div class="grid" id="seasons">${seasons.map((s) =>
              `<button class="season" tabindex="0" data-season="${s.seasonNumber}">${s.seasonNumber === 0 ? "Specials" : "Season " + s.seasonNumber} (${s.episodeCount} ep)</button>`).join("")}</div>
              <div id="episodes"></div>` : ""}
          </div>
        </div>`;

      const srcCycle = () => {
        const all = SRC.all();
        settings.sourceId = all[(all.findIndex((s) => s.id === settings.sourceId) + 1) % all.length].id;
        saveSettings();
        document.getElementById("changeSrc").textContent = `Source: ${SRC.get(settings.sourceId).label}`;
        toast(`Source: ${SRC.get(settings.sourceId).label}`);
      };
      document.getElementById("changeSrc").addEventListener("click", srcCycle);

      if (type === "movie") {
        document.getElementById("play").addEventListener("click", () => {
          openPlayer({ type, id, title: d.title || d.name, imdbId, season: null, episode: null });
        });
      } else {
        const epsBox = document.getElementById("episodes");
        root.querySelectorAll(".season").forEach((btn) =>
          btn.addEventListener("click", async () => {
            const sn = Number(btn.dataset.season);
            epsBox.innerHTML = `<h2>Season ${sn} — loading…</h2>`;
            try {
              const epData = await T.get(`/tv/${id}/season/${sn}`);
              const eps = (epData.episodes || []).filter((e) => e.episode_number > 0);
              epsBox.innerHTML = `<h2>Season ${sn}</h2><div class="grid">${eps
                .map(
                  (ep) =>
                    `<button tabindex="0" data-ep="${ep.episode_number}">E${ep.episode_number} · ${esc(ep.name)}</button>`
                )
                .join("")}</div>`;
              epsBox.querySelectorAll("[data-ep]").forEach((b) =>
                b.addEventListener("click", () => {
                  openPlayer({
                    type, id, title: `${d.name || d.title}`,
                    imdbId, season: sn, episode: Number(b.dataset.ep),
                  });
                })
              );
              btn.focus();
            } catch (e) {
              epsBox.innerHTML = `<p class="dim">Could not load episodes: ${esc(e.message)}</p>`;
            }
          })
        );
      }
      focusFirst();
    } catch (e) {
      root.innerHTML = `<h2>Failed to load</h2><p class="dim">${esc(e.message)}</p>
        <p style="margin-top:16px"><button data-retry>Retry</button></p>`;
    }
  }

  // ── player ──
  let playerState = null;
  function openPlayer(t) {
    playerState = t;
    view = "player";
    const src = SRC.get(settings.sourceId);
    const url = SRC.url(settings.sourceId, t.type, t.id, t.imdbId, t.season, t.episode, settings.subtitleLang);
    setHTML(`<div class="player">
      <iframe id="stream" src="${esc(url)}" allow="autoplay; fullscreen; encrypted-media"></iframe>
      <div class="player-bar" id="pbar">
        <button id="pback" tabindex="0">◀ Back</button>
        <span class="title">${esc(t.title)}${t.season ? ` — S${t.season}E${t.episode}` : ""}</span>
        <span class="badge">${esc(src.label)}</span>
        <div class="spacer"></div>
        <button id="psrc" tabindex="0">Source: ${esc(src.label)}</button>
      </div>
    </div>`);
    document.getElementById("pback").addEventListener("click", closePlayer);
    document.getElementById("psrc").addEventListener("click", () => {
      const all = SRC.all();
      settings.sourceId = all[(all.findIndex((s) => s.id === settings.sourceId) + 1) % all.length].id;
      saveSettings();
      openPlayer(playerState);
    });
    // auto-hide the bar over playback; any key brings it back
    const bar = document.getElementById("pbar");
    const hide = () => bar.classList.add("hide");
    let hideT = setTimeout(hide, 5000);
    window.addEventListener("keydown", function peek() {
      bar.classList.remove("hide");
      clearTimeout(hideT);
      hideT = setTimeout(hide, 5000);
    });
    document.getElementById("pback").focus();
  }

  function closePlayer() {
    playerState = null;
    render("detail", current, true);
  }

  // ── global click delegation (buttons rendered above) ──
  app.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-nav]");
    if (nav) return render(nav.dataset.nav, null);
    if (e.target.closest("[data-retry]")) return render(view, current, true);
    const card = e.target.closest(".card");
    if (card) return render("detail", { type: card.dataset.type, id: Number(card.dataset.id) });
  });

  // entry
  render("boot", null, true);
})();
