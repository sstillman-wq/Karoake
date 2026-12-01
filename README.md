# Parody Karaoke

Pick a song and a category. The app writes new lyrics on that theme that fit the song's rhythm. A karaoke video plays in the corner, the parody line shows big in the middle, and the real line shows small at the bottom, all timed to the music.

> **Zombie** + **Trader Joe's Products** → "White sliced bread, white sliced bread" (big), "In your head, in your head" (small)

## Run it

```bash
npm install
cp .env.example .env.local     # then fill in the keys below
npm run dev                    # http://localhost:3000
```

| Variable | Needed? | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Yes** | Writes the parody lyrics. Get one at console.anthropic.com. Only the server uses it, so it never reaches the browser. |
| `YOUTUBE_API_KEY` | Optional | Finds a karaoke video automatically. Without it, paste a YouTube link in step 3. The free quota covers about 100 searches a day, and each song's result is remembered after the first search. |
| `PARODY_EFFORT` | Optional | `low` (default, fastest), `medium` or `high`. Higher settings fit the syllables more closely but take longer to write. |

**Party setup:** open the app on a laptop connected to the TV, then press **F** for full screen.

Other commands: `npm test` runs the timing tests, and `npm run build` makes a production build. For Vercel, import the repo and add the same variables.

## Controls on the singing screen

| Key | Button | What it does |
|---|---|---|
| Space | ❚❚ / ▶ | Pause or play. The lyrics freeze with the video. Pausing inside the YouTube player has the same effect. |
| R | ↺ | Restart from the beginning |
| → or + | + | Show lyrics 0.25 s **earlier**. Use this when the words come in late. |
| ← or − | − | Show lyrics 0.25 s **later** |
| P | Preview | Show or hide the next parody line, dimmed |
| F | ⛶ | Full screen |
| | ↻ New lyrics | Write a fresh parody for this song and category |

The timing nudge is saved for each video, so you only fix a song once. If you click into the YouTube player, the keyboard shortcuts stop working until you click elsewhere on the page.

## How it works

```
Browser                                  Server (Next.js API routes)
───────                                  ───────────────────────────
Setup screen ── search ────────────────▶ /api/search  → LRCLIB (free timed lyrics)
             ── pick song ─────────────▶ /api/track   → LRCLIB, parse LRC → [{time, text}]
             ── find video ────────────▶ /api/video   → YouTube Data API (optional)
             ── generate ──────────────▶ /api/parody  → Claude API
Sing screen: YouTube player + sync engine (reads the video's clock 60×/second)
```

### Files, in reading order

| File | What it does |
|---|---|
| `lib/lrc.ts` | `parseLrc` turns `[01:12.50] In your head` into `{time: 72.5, text: "In your head"}`. It keeps blank rows because they mark where a line ends. `frameAt(lines, t)` decides what to show at time `t`: a line, a blank gap, or a 3-2-1 countdown. |
| `app/components/Sing.tsx` | The singing screen. The core is the `tick` loop: `t = player.getCurrentTime() + offset`, then `frameAt`, then update the screen only if something changed. The **video is the only clock**, so pausing, seeking and ads keep the lyrics in step with no extra code. |
| `lib/parody.ts` | Writes the parody (see the next section). |
| `app/components/Setup.tsx` | Song search, the category picker (with sub-choices for cities and star ratings) and the optional video link. |
| `app/page.tsx` | Moves between the three steps (Setup → Loading → Sing) and loads saved copies before calling the API. |
| `lib/storage.ts` | Saves tracks, videos, timing nudges and parodies in the browser. Repeating a song and category is instant. |
| `lib/categories.ts` | The preset category list. Add new ones here. |
| `lib/youtube.ts` | Loads the YouTube player and reads video IDs from any kind of YouTube link. |

### How the parody gets written (`lib/parody.ts`)

1. **Remove duplicates.** A chorus that's sung six times is written once, so repeated lines always stay identical.
2. **Count in code, then ask Claude.** Each line goes to `claude-opus-5-5` with its syllable count and last word, counted by the `syllable` package, because language models count syllables badly. The answer comes back as strict JSON: one string per line.
3. **Retry once** if the number of lines is wrong.
4. **Check the rhythm.** Lines that are off by more than one syllable get one targeted rewrite. A rewrite is kept only if it's closer.
5. **Rebuild** the full song in its original order.

Every category gets a clean-language rule except **POOP VERSION**, which asks for bathroom humor (nothing sexual) and turns the screen brown and drippy. If a safety check declines a strange custom category, the API automatically retries on a fallback model (`fallbacks: "default"`).

## Changes from the PRD

- **Saved data is stored in the browser instead of Supabase.** One laptop at a party doesn't need a database, and every table in the PRD was a cache anyway. `lib/storage.ts` is the single place to swap in Supabase later.
- **The video corner is 356×200 instead of 320×180.** YouTube requires embedded players to be at least 200 px tall.
- **The LRC parser accepts more formats** than the PRD version: `[mm:ss]` without decimals, Windows line endings, and several time tags on one row. It also keeps blank rows so it can detect gaps.
- **The YouTube key is optional.** Without one, you paste a video link.

## Known limits

- If a karaoke video is at a different **tempo** from the original recording, the nudge can't fix it. Paste a different video.
- Lyrics are displayed under the assumption of private use. A public release needs music and lyric licensing.
