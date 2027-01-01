// ── TMDB API types (only what we use) ────────────────────────────────────────

export type MediaType = "movie" | "tv";

export interface MediaSummary {
  id: number;
  mediaType: MediaType;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  rating: number; // 0-10
  year: number | null; // release/first-air year
  genreIds: number[];
}

export interface Genre {
  id: number;
  name: string;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface SeasonSummary {
  id: number;
  seasonNumber: number;
  name: string;
  episodeCount: number;
  posterPath: string | null;
  airYear: number | null;
  overview: string;
}

export interface Episode {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  stillPath: string | null;
  runtime: number | null;
  airDate: string | null;
  rating: number;
}

export interface MediaDetail extends MediaSummary {
  tagline: string | null;
  runtime: number | null; // minutes (movie); avg episode runtime for tv
  genres: Genre[];
  cast: CastMember[];
  imdbId: string | null;
  status: string;
  seasons: SeasonSummary[]; // tv only
  numberOfSeasons: number;
  numberOfEpisodes: number;
  originalLanguage: string;
  networks: string[];
}

export interface Paged<T> {
  page: number;
  results: T[];
  totalPages: number;
  totalResults: number;
}

export interface ImageSet {
  posters: { filePath: string; width: number; height: number }[];
  backdrops: { filePath: string; width: number; height: number }[];
  logos: { filePath: string; width: number; height: number }[];
}
