import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLrc, frameAt } from "./lrc.ts";

const SONG = `[ar:The Cranberries]
[00:10.00] Another head hangs lowly
[00:14.50] Child is slowly taken
[00:19.00]
[00:40.00] In your head
[00:42]In your head
[01:00.00][01:10.00] Zombie
`;

test("parseLrc handles metadata, blanks, missing decimals, and multi-tags", () => {
  const lines = parseLrc(SONG);
  assert.deepEqual(lines.map((l) => [l.time, l.text]), [
    [10, "Another head hangs lowly"],
    [14.5, "Child is slowly taken"],
    [19, ""],
    [40, "In your head"],
    [42, "In your head"],
    [60, "Zombie"],
    [70, "Zombie"],
  ]);
});

test("parseLrc handles Windows line endings", () => {
  assert.equal(parseLrc("[00:01.00] a\r\n[00:02.00] b\r\n")[1].text, "b");
});

test("frameAt: intro, lines, gaps and countdown", () => {
  const lines = parseLrc(SONG);
  assert.deepEqual(frameAt(lines, 0), { kind: "gap", nextIndex: 0, countdown: null }); // intro, 10s away
  assert.deepEqual(frameAt(lines, 7.5), { kind: "gap", nextIndex: 0, countdown: 3 });
  assert.deepEqual(frameAt(lines, 11), { kind: "line", index: 0 });
  assert.deepEqual(frameAt(lines, 15), { kind: "line", index: 1 });
  assert.deepEqual(frameAt(lines, 25), { kind: "gap", nextIndex: 3, countdown: null }); // blank marker
  assert.deepEqual(frameAt(lines, 38.2), { kind: "gap", nextIndex: 3, countdown: 2 });
  assert.deepEqual(frameAt(lines, 41), { kind: "line", index: 3 });
  // Line at 42 has no end marker and the next line is 18s later: shown for 7s, then blank.
  assert.deepEqual(frameAt(lines, 45), { kind: "line", index: 4 });
  assert.deepEqual(frameAt(lines, 52), { kind: "gap", nextIndex: 5, countdown: null });
  assert.deepEqual(frameAt(lines, 58.5), { kind: "gap", nextIndex: 5, countdown: 2 });
});
