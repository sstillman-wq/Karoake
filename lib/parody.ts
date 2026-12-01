// Server-only: writes parody lyrics with the Claude API (F4).
//
// Flow:
//   1. Dedupe the song's lines, remembering where each one goes (a chorus is written once).
//   2. Ask Claude for one replacement per unique line, telling it each line's syllable
//      count and last word (counted here in code, since models count syllables poorly).
//   3. If the list comes back the wrong length, ask again once.
//   4. Re-check syllables in code; lines off by more than 1 get one targeted rewrite.
//   5. Rebuild the full song from the map in step 1.
import Anthropic from "@anthropic-ai/sdk";
import { syllable } from "syllable";
import { isPoop } from "./categories";

const MODEL = "claude-opus-5-5";
const EFFORT = (process.env.PARODY_EFFORT ?? "low") as "low" | "medium" | "high";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment

// Structured output: Claude must return exactly {"lines": ["...", "..."]}.
const SCHEMA = {
  type: "object",
  properties: { lines: { type: "array", items: { type: "string" } } },
  required: ["lines"],
  additionalProperties: false,
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const syllables = (s: string) => syllable(s.replace(/[^\p{L}\p{N}' -]/gu, " "));
const lastWord = (s: string) => s.trim().split(/\s+/).pop()?.replace(/[^\p{L}\p{N}']/gu, "") ?? "";

function systemPrompt(category: string) {
  const poop = isPoop(category);
  return [
    "You write parody karaoke lyrics for a private party. Each original lyric line gets one replacement line that a singer can sing to the same melody on first read.",
    poop
      ? "THEME: POOP VERSION. Every line is gross-out bathroom humor: poop, farts, toilets, diarrhea, clogged plumbing, toilet paper, bad gas, port-a-potties. Crude and silly is the goal. Keep it to bathroom humor: nothing sexual, no slurs."
      : `THEME: "${category}". Every line should sound like it came from that source: its vocabulary, names, phrasing, and tone. Lean into recognizable specifics (product names, titles, places, jargon) so the room gets the joke.`,
    "Rules:",
    "- Match each line's syllable count (given as [N syl]) as exactly as you can; never be off by more than 1.",
    "- End each line with a word that rhymes with, or at least matches the vowel sound of, the original's last word (given as 'ends: word').",
    "- Keep the stress pattern singable: short punchy words where the original has them.",
    "- Repetition in the original is a feature: if an original line repeats a phrase, the parody repeats its phrase the same way.",
    "- Write original lines. Short references (titles, names, product names) are fine; never copy long passages of real copyrighted text.",
    poop ? "" : "- Keep it clean: no profanity, slurs, or sexual content.",
    "- Return exactly one parody line per numbered line, in order, with no numbering in the strings.",
  ].filter(Boolean).join("\n");
}

const describe = (lines: string[]) =>
  lines.map((l, i) => `${i + 1}. [${syllables(l)} syl, ends: ${lastWord(l)}] ${l}`).join("\n");

async function ask(category: string, userText: string): Promise<string[]> {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    // If a safety check declines (e.g. an odd custom category), let the API retry on a fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: EFFORT, format: { type: "json_schema", schema: SCHEMA } },
    system: systemPrompt(category),
    messages: [{ role: "user", content: userText }],
  });
  if (response.stop_reason === "refusal") {
    throw new Error("The model declined this category. Try a different one.");
  }
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const parsed = JSON.parse(text) as { lines: string[] };
  return parsed.lines.map((l) => l.trim());
}

export async function generateParody(allLines: string[], category: string): Promise<string[]> {
  // 1. Dedupe. `slot[i]` = index into `unique` for original line i (or -1 for blank rows).
  const unique: string[] = [];
  const indexOf = new Map<string, number>();
  const slot = allLines.map((line) => {
    if (!line.trim()) return -1;
    const key = norm(line);
    if (!indexOf.has(key)) { indexOf.set(key, unique.length); unique.push(line.trim()); }
    return indexOf.get(key)!;
  });
  if (unique.length === 0) return allLines.map(() => "");

  // 2 + 3. Generate, retrying once on a length mismatch.
  const request = `Write the parody. ${unique.length} lines:\n\n${describe(unique)}`;
  let out = await ask(category, request);
  if (out.length !== unique.length) {
    out = await ask(category, `${request}\n\nIMPORTANT: return exactly ${unique.length} strings.`);
    if (out.length !== unique.length) throw new Error("Parody came back with the wrong number of lines.");
  }

  // 4. Syllable check in code; rewrite the worst offenders once.
  const bad = unique
    .map((orig, i) => ({ i, orig, want: syllables(orig), got: syllables(out[i] ?? "") }))
    .filter((x) => Math.abs(x.want - x.got) > 1);
  if (bad.length > 0) {
    const fixRequest =
      `These parody lines don't fit the rhythm. Rewrite each to hit the target syllable count exactly and keep the end rhyme. ${bad.length} lines:\n\n` +
      bad.map((b, k) => `${k + 1}. original: "${b.orig}" (${b.want} syl, ends: ${lastWord(b.orig)}) | current parody: "${out[b.i]}" (${b.got} syl)`).join("\n");
    try {
      const fixed = await ask(category, fixRequest);
      if (fixed.length === bad.length) {
        bad.forEach((b, k) => {
          // Keep the rewrite only if it is actually closer.
          if (Math.abs(syllables(fixed[k]) - b.want) < Math.abs(b.got - b.want)) out[b.i] = fixed[k];
        });
      }
    } catch {
      // The first draft is still singable; ship it rather than fail.
    }
  }

  // 5. Rebuild the full song in original order.
  return slot.map((s) => (s === -1 ? "" : out[s]));
}
