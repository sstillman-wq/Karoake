// Timed-lyrics helpers: parsing LRC text and deciding what to show at a given moment.
// Shared by the server (API routes) and the browser (sync engine).

/** One row of a song. `text` is "" for blank rows, which mark the end of a sung line. */
export type LyricLine = { time: number; text: string };

/**
 * Turns LRCLIB's `syncedLyrics` (LRC format) into a sorted list of {time, text}.
 *
 *   [01:12.50] In your head   ->  { time: 72.5, text: "In your head" }
 *   [01:20.00]               ->  { time: 80,   text: "" }   (kept: it marks a gap)
 *
 * Handles [mm:ss], [mm:ss.xx], [mm:ss:xx], Windows line endings, and rows that
 * carry several time tags ("[00:10.00][00:50.00] chorus line").
 */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    if (tags.length === 0) continue; // metadata rows like [ar:Artist] have no digits
    const text = raw.replace(/\[[^\]]*\]/g, "").trim();
    for (const m of tags) {
      const seconds = Number(m[2].replace(":", "."));
      out.push({ time: Number(m[1]) * 60 + seconds, text });
    }
  }
  out.sort((a, b) => a.time - b.time);
  // Collapse back-to-back blank rows; one gap marker is enough.
  return out.filter((l, i) => l.text || (i > 0 && out[i - 1].text));
}

/** Lines that are actually sung (non-blank). */
export const sungLines = (lines: LyricLine[]) => lines.filter((l) => l.text);

export const GAP_SECONDS = 8; // instrumental breaks longer than this go blank (F5)
const MAX_LINE_SECONDS = 7; // a line with no end marker is hidden after this long
const COUNTDOWN_SECONDS = 3;

export type Frame =
  | { kind: "line"; index: number } // show line `index`
  | { kind: "gap"; nextIndex: number; countdown: number | null }; // blank, maybe 3-2-1

/**
 * What should be on screen at time `t` (seconds, already offset-adjusted)?
 * Pure function so it is easy to test; the sync engine calls it ~60x a second.
 */
export function frameAt(lines: LyricLine[], t: number): Frame {
  // findLastIndex: the most recent row whose timestamp has passed.
  let i = -1;
  for (let k = lines.length - 1; k >= 0; k--) {
    if (lines[k].time <= t) { i = k; break; }
  }

  const nextSung = lines.findIndex((l, k) => k > i && l.text);
  const nextTime = nextSung === -1 ? Infinity : lines[nextSung].time;

  // Is the current row a sung line that is still going?
  if (i >= 0 && lines[i].text) {
    const nextRowTime = i + 1 < lines.length ? lines[i + 1].time : Infinity;
    const longGapAfter = nextRowTime - lines[i].time > GAP_SECONDS;
    if (!longGapAfter || t < lines[i].time + MAX_LINE_SECONDS) {
      return { kind: "line", index: i };
    }
  }

  // Otherwise we're in a gap (intro, blank marker, or a stale line in a long break).
  const gapStart = i >= 0 ? lines[i].time : 0;
  const remaining = nextTime - t;
  const longGap = nextTime - gapStart > GAP_SECONDS;
  const countdown =
    longGap && remaining <= COUNTDOWN_SECONDS && remaining > 0 ? Math.ceil(remaining) : null;
  return { kind: "gap", nextIndex: nextSung, countdown };
}
