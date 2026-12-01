// GET /api/video?title=Zombie&artist=The Cranberries  ->  candidate karaoke video IDs (F2)
// Uses the YouTube Data API. Each search costs 100 of the 10,000 free daily quota units,
// so results are cached in the browser per song. Without a key, the user pastes a link.
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return NextResponse.json({ ids: [], reason: "no-key" });
  const p = new URL(req.url).searchParams;
  const q = `${p.get("title") ?? ""} ${p.get("artist") ?? ""} karaoke`;
  const url =
    "https://www.googleapis.com/youtube/v3/search?part=id&type=video&maxResults=8" +
    `&videoEmbeddable=true&q=${encodeURIComponent(q)}&key=${key}`;
  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return NextResponse.json({ ids: [], reason: `youtube-${res.status}` });
    const data = (await res.json()) as { items?: { id: { videoId?: string } }[] };
    const ids = (data.items ?? []).map((i) => i.id.videoId).filter(Boolean);
    return NextResponse.json({ ids });
  } catch {
    return NextResponse.json({ ids: [], reason: "network" });
  }
}
