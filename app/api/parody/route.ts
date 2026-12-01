// POST /api/parody  { lines: string[], category: string }  ->  { lines: string[] }
// Runs on the server so the Anthropic API key never reaches the browser.
import { NextResponse } from "next/server";
import { generateParody } from "../../../lib/parody";
import { MAX_CUSTOM_CATEGORY } from "../../../lib/categories";

export const maxDuration = 60; // seconds; generation usually takes 5-15

export async function POST(req: Request) {
  const body = (await req.json()) as { lines?: unknown; category?: unknown };
  const lines = Array.isArray(body.lines) ? body.lines.map(String) : null;
  const category = typeof body.category === "string" ? body.category.trim() : "";
  if (!lines || lines.length === 0 || lines.length > 400) {
    return NextResponse.json({ error: "Bad lyrics" }, { status: 400 });
  }
  if (!category || category.length > MAX_CUSTOM_CATEGORY + 60) {
    return NextResponse.json({ error: "Bad category" }, { status: 400 });
  }
  try {
    return NextResponse.json({ lines: await generateParody(lines, category) });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
