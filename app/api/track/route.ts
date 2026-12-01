// GET /api/track?id=123  ->  the song's parsed timed lyrics
import { NextResponse } from "next/server";
import { getLrclib } from "../../../lib/lrclib";
import { parseLrc } from "../../../lib/lrc";

export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  try {
    const r = await getLrclib(id);
    if (!r.syncedLyrics) return NextResponse.json({ error: "No timed lyrics for this song" }, { status: 404 });
    return NextResponse.json({
      id: r.id, title: r.trackName, artist: r.artistName, duration: r.duration,
      lines: parseLrc(r.syncedLyrics),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
