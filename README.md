# Streambert v3

TypeScript rebuild of [Streambert](https://github.com/truelockmc/streambert) — stream any Movie, TV Series or Anime. Electron + React + TypeScript + Tailwind, GPL-3.0, cleaner bones.

## Status: alpha

Working:
- Home (trending hero + rows), Search, Movie/TV detail (seasons/episodes, cast)
- Player modal with all 10 hoster sources, source switcher, next-episode
- Watchlist / watched / continue-watching library
- Ad-block (main-process webRequest, session counter), clean-UA + intercept headers for picky hosters
- Settings: TMDB token, default source, accent color, subtitle lang

## Dev

```bash
npm install
cp .env.example .env   # add your TMDB read token (or enter it in-app on first launch)
npm run start          # build + run Electron
npm run dev            # vite dev server only
npm run typecheck
```

## Roadmap
- Downloads (ffmpeg/vid-dl integration) · Anime (AniList + AllManga) · Discord RPC · popout player · updater + CI installers
