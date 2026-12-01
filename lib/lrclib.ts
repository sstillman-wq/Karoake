// Server-only: talks to LRCLIB (https://lrclib.net/docs), the free synced-lyrics database.
// Naming the app in User-Agent roughly doubles the rate limit (~90 requests/min per IP).
const HEADERS = { "User-Agent": "ParodyKaraoke/1.0 (private party app)" };

export type LrclibRecord = {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string | null;
  duration: number;
  syncedLyrics: string | null;
};

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: HEADERS, next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`LRCLIB returned ${res.status}`);
  return res.json() as Promise<T>;
}

export const searchLrclib = (q: string) =>
  get<LrclibRecord[]>(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);

export const getLrclib = (id: number) => get<LrclibRecord>(`https://lrclib.net/api/get/${id}`);
