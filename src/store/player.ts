import { create } from "zustand";
import type { Episode } from "../lib/types";

export interface PlayTarget {
  type: "movie" | "tv";
  id: number;
  title: string;
  backdropPath: string | null;
  posterPath: string | null;
  year: number | null;
  imdbId?: string | null;
  season?: number;
  episode?: number;
  /** full episode list of the current season, for next/prev */
  episodes?: Episode[];
}

interface PlayerState {
  target: PlayTarget | null;
  /** source chosen by the user for the current playback (null = use default) */
  sourceId: string | null;
  open: (t: PlayTarget) => void;
  close: () => void;
  setSource: (id: string | null) => void;
}

export const usePlayer = create<PlayerState>((set) => ({
  target: null,
  sourceId: null,
  open: (t) => set({ target: t, sourceId: null }),
  close: () => set({ target: null }),
  setSource: (id) => set({ sourceId: id }),
}));
