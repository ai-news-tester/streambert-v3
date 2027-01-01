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
  sourceId: string | null; // null = use default
  open: (t: PlayTarget) => void;
  setSource: (id: string | null) => void;
  close: () => void;
}

export const usePlayer = create<PlayerState>((set) => ({
  target: null,
  sourceId: null,
  open: (t) => set({ target: t, sourceId: null }),
  setSource: (id) => set({ sourceId: id }),
  close: () => set({ target: null }),
}));
