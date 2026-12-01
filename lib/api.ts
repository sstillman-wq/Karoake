// Browser-side calls to our own API routes.
import * as store from "./storage";
import type { Track } from "./storage";

export async function json<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** Writes (or rewrites) the parody for a song + category and saves it. */
export async function fetchParody(track: Track, category: string): Promise<string[]> {
  const res = await fetch("/api/parody", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lines: track.lines.map((l) => l.text), category }),
  });
  const { lines } = await json<{ lines: string[] }>(res);
  store.saveParody(track.id, category, lines);
  return lines;
}
