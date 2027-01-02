// ── Source URL builders (subset of Streambert v3's proven set) ────────────────
// Only sources that take plain ids and need no request surgery — TV browsers
// can't rewrite headers. Movies use TMDB ids except where noted (IMDb).
(function () {
  "use strict";
  const SOURCES = [
    {
      id: "vidfast", label: "Vidfast", langParam: "sub",
      params: { autoPlay: "true", poster: "true", title: "true", pip: "hide" },
      movie: (id) => `https://vidfast.vc/movie/${id}`,
      tv: (id, s, e) => `https://vidfast.vc/tv/${id}/${s}/${e}`,
    },
    {
      id: "vidsrc", label: "VidSrc", langParam: "ds_lang",
      params: { autoplay: "1" },
      movie: (id) => `https://vsembed.su/embed/movie/${id}`,
      tv: (id, s, e) => `https://vsembed.su/embed/tv/${id}/${s}/${e}`,
    },
    {
      id: "vidlink", label: "VidLink",
      params: {},
      movie: (id) => `https://vidlink.pro/movie/${id}`,
      tv: (id, s, e) => `https://vidlink.pro/tv/${id}/${s}/${e}`,
    },
    {
      id: "vidrift", label: "Vidrift", langParam: "sub",
      params: { title: "true", hide: "next,episodes,cast" },
      movie: (id) => `https://embed.vidrift.net/embed/movie/${id}`,
      tv: (id, s, e) => `https://embed.vidrift.net/embed/tv/${id}/${s}/${e}`,
    },
    {
      id: "multiembed", label: "MultiEmbed", idType: "imdb",
      params: {},
      movie: (id) => `https://multiembed.mov/?video_id=${id}`,
      tv: (id, s, e) => `https://multiembed.mov/?video_id=${id}&s=${s}&e=${e}`,
    },
  ];

  window.StreambertSources = {
    all: () => SOURCES,
    get(id) { return SOURCES.find((s) => s.id === id) || SOURCES[0]; },

    url(sourceId, type, tmdbId, imdbId, season, episode, subtitleLang) {
      const src = this.get(sourceId);
      const rawId = src.idType === "imdb" ? imdbId || "" : String(tmdbId);
      const base =
        type === "movie"
          ? src.movie(rawId)
          : src.tv(rawId, season || 1, episode || 1);
      const qs = new URLSearchParams(src.params);
      if (src.langParam && subtitleLang) qs.set(src.langParam, subtitleLang);
      const str = qs.toString();
      return str ? `${base}${base.includes("?") ? "&" : "?"}${str}` : base;
    },
  };
})();
