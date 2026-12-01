// GET /api/search?q=zombie cranberries  ->  songs that have timed lyrics (F1)
import { NextResponse } from "next/server";
import { searchLrclib } from "../../../lib/lrclib";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json([]);
  try {
    const records = await searchLrclib(q);
    const seen = new Set<string>();
    const results = records
      .filter((r) => r.syncedLyrics) // only songs we can time
      .filter((r) => {
        // LRCLIB often has the same song on several albums; show it once.
        const key = `${r.trackName}|${r.artistName}`.toLowerCase();
        return !seen.has(key) && seen.add(key);
      })
      .map((r) => ({ id: r.id, title: r.trackName, artist: r.artistName, album: r.albumName, duration: r.duration }));
    return NextResponse.json(results);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
