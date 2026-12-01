// Browser-only cache (replaces the PRD's Supabase tables for a single-laptop party).
// Everything here is a cache: clearing it just means things get re-fetched/re-generated.
import type { LyricLine } from "./lrc";

export type Track = { id: number; title: string; artist: string; duration: number; lines: LyricLine[] };

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the app still works, it just won't remember.
  }
}

// "tracks" table: parsed timed lyrics, so LRCLIB is called once per song.
export const getTrack = (id: number) => read<Track>(`pk:track:${id}`);
export const saveTrack = (t: Track) => write(`pk:track:${t.id}`, t);

// "videos" table: which karaoke video goes with a song (+ search results to fall back through).
export type VideoChoice = { ids: string[]; index: number };
export const getVideo = (trackId: number) => read<VideoChoice>(`pk:video:${trackId}`);
export const saveVideo = (trackId: number, v: VideoChoice) => write(`pk:video:${trackId}`, v);

// Timing nudge per video (F7).
export const getOffset = (videoId: string) => read<number>(`pk:offset:${videoId}`) ?? 0;
export const saveOffset = (videoId: string, s: number) => write(`pk:offset:${videoId}`, s);

// "parodies" table: one generated parody per song + category.
const parodyKey = (trackId: number, category: string) => `pk:parody:${trackId}:${category.toLowerCase()}`;
export const getParody = (trackId: number, category: string) => read<string[]>(parodyKey(trackId, category));
export const saveParody = (trackId: number, category: string, lines: string[]) =>
  write(parodyKey(trackId, category), lines);

// Small UI preferences.
export const getPref = (name: string, fallback: boolean) => read<boolean>(`pk:pref:${name}`) ?? fallback;
export const savePref = (name: string, v: boolean) => write(`pk:pref:${name}`, v);
