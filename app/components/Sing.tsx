"use client";
// Step 4: the singing screen.
//
// The YouTube player is the ONLY clock. Every animation frame we ask the video what
// time it is, add the timing nudge, and show the matching line. So pause, resume,
// seeking in the player, and ads all keep the lyrics in step with no extra code.
import { useCallback, useEffect, useRef, useState } from "react";
import { frameAt, type Frame } from "../../lib/lrc";
import { isPoop } from "../../lib/categories";
import { fetchParody } from "../../lib/api";
import * as store from "../../lib/storage";
import type { Track, VideoChoice } from "../../lib/storage";
import { EMBED_BLOCKED, PLAYING, loadYouTubeApi, parseYouTubeId, type YTPlayer } from "../../lib/youtube";

type Props = {
  track: Track;
  parody: string[];
  category: string;
  video: VideoChoice;
  onBack: () => void;
  onParody: (lines: string[]) => void;
  onVideo: (v: VideoChoice) => void;
};

const NUDGE = 0.25; // seconds per press (F7)

export default function Sing({ track, parody, category, video, onBack, onParody, onVideo }: Props) {
  const lines = track.lines;
  const videoId = video.ids[video.index] as string | undefined;

  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const offset = useRef(0);

  const [frame, setFrame] = useState<Frame>({ kind: "gap", nextIndex: 0, countdown: null });
  const [offsetShown, setOffsetShown] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState(() => store.getPref("preview", true));
  const [regenerating, setRegenerating] = useState(false);
  const [message, setMessage] = useState("");
  const [paste, setPaste] = useState("");

  const poop = isPoop(category);

  // Load the saved nudge whenever the video changes.
  useEffect(() => {
    offset.current = videoId ? store.getOffset(videoId) : 0;
    setOffsetShown(offset.current);
  }, [videoId]);

  // Create the YouTube player once per video.
  useEffect(() => {
    if (!videoId || !holder.current) return;
    let cancelled = false;
    setReady(false);
    setStarted(false);
    const mount = document.createElement("div");
    holder.current.replaceChildren(mount);

    loadYouTubeApi().then(() => {
      if (cancelled || !window.YT) return;
      player.current = new window.YT.Player(mount, {
        videoId,
        width: "100%",
        height: "100%",
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => !cancelled && setReady(true),
          onStateChange: (e: { data: number }) => {
            setPlaying(e.data === PLAYING);
            if (e.data === PLAYING) setStarted(true); // also covers pressing play inside the player
          },
          onError: (e: { data: number }) => {
            if (!EMBED_BLOCKED.includes(e.data)) return;
            // This video can't be embedded: fall back to the next search result.
            if (video.index + 1 < video.ids.length) {
              setMessage("That video can’t be embedded, trying the next one…");
              onVideo({ ...video, index: video.index + 1 });
            } else {
              setMessage("No playable video found. Paste a YouTube karaoke link below.");
              onVideo({ ids: [], index: 0 });
            }
          },
        },
      });
    });
    return () => {
      cancelled = true;
      player.current?.destroy();
      player.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // The sync engine: ~60 times a second, read the video clock and pick the line.
  useEffect(() => {
    let raf = 0;
    let lastKey = "";
    const tick = () => {
      const p = player.current;
      if (p && typeof p.getCurrentTime === "function") {
        const t = p.getCurrentTime() + offset.current;
        const f = frameAt(lines, t);
        // Only re-render when what's on screen actually changes.
        const key = f.kind === "line" ? `l${f.index}` : `g${f.nextIndex}:${f.countdown}`;
        if (key !== lastKey) { lastKey = key; setFrame(f); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lines]);

  // ---- Controls ---------------------------------------------------------------

  const togglePause = useCallback(() => {
    const p = player.current;
    if (!p) return;
    if (p.getPlayerState() === PLAYING) p.pauseVideo();
    else { p.playVideo(); setStarted(true); }
  }, []);

  const restart = useCallback(() => {
    player.current?.seekTo(0, true);
    player.current?.playVideo();
  }, []);

  const nudge = useCallback((delta: number) => {
    offset.current = Math.round((offset.current + delta) * 100) / 100;
    setOffsetShown(offset.current);
    if (videoId) store.saveOffset(videoId, offset.current);
  }, [videoId]);

  const regenerate = useCallback(async () => {
    setRegenerating(true);
    setMessage("");
    try {
      onParody(await fetchParody(track, category));
    } catch (e) {
      setMessage(`Couldn’t regenerate: ${(e as Error).message}`);
    } finally {
      setRegenerating(false);
    }
  }, [track, category, onParody]);

  const togglePreview = useCallback(() => {
    setPreview((v) => { store.savePref("preview", !v); return !v; });
  }, []);

  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }, []);

  // Keyboard shortcuts. (They pause while the YouTube player itself has focus;
  // click anywhere on the page to give them back.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key;
      if (k === " ") { e.preventDefault(); togglePause(); }
      else if (k === "r" || k === "R") restart();
      else if (k === "+" || k === "=" || k === "ArrowRight") nudge(+NUDGE);
      else if (k === "-" || k === "_" || k === "ArrowLeft") nudge(-NUDGE);
      else if (k === "f" || k === "F") fullscreen();
      else if (k === "p" || k === "P") togglePreview();
      else return;
      (document.activeElement as HTMLElement | null)?.blur?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePause, restart, nudge, fullscreen, togglePreview]);

  // Poop mode paints the whole page brown.
  useEffect(() => {
    document.body.classList.toggle("poop", poop);
    return () => document.body.classList.remove("poop");
  }, [poop]);

  // ---- What to show -----------------------------------------------------------

  const current = frame.kind === "line" ? frame.index : -1;
  const nextIdx = frame.kind === "line" ? lines.findIndex((l, k) => k > current && l.text) : frame.nextIndex;

  const big = current >= 0 ? parody[current] : "";
  const small = current >= 0 ? lines[current].text : "";
  const upcoming = nextIdx >= 0 ? parody[nextIdx] : "";

  const offsetLabel =
    offsetShown === 0 ? "in sync" : `lyrics ${Math.abs(offsetShown).toFixed(2)}s ${offsetShown > 0 ? "earlier" : "later"}`;

  return (
    <main className={`sing ${poop ? "sing-poop" : ""}`}>
      {poop && <div className="drips" aria-hidden><i /><i /><i /><i /><i /><i /><i /></div>}

      <div className="meta">
        <button className="link" onClick={onBack}>← New song</button>
        <span>{track.title} · {track.artist} — <em>{category}</em></span>
      </div>

      <div className="video">
        {videoId ? (
          <div ref={holder} className="player" />
        ) : (
          <form
            className="paste"
            onSubmit={(e) => {
              e.preventDefault();
              const id = parseYouTubeId(paste);
              if (id) { setMessage(""); onVideo({ ids: [id], index: 0 }); }
              else setMessage("That doesn’t look like a YouTube link.");
            }}
          >
            <p>No karaoke video yet.</p>
            <input placeholder="Paste a YouTube link" value={paste} onChange={(e) => setPaste(e.target.value)} />
            <button type="submit">Use video</button>
          </form>
        )}
      </div>

      <section className="stage" aria-live="polite">
        {frame.kind === "gap" && frame.countdown !== null ? (
          <div className="countdown" key={frame.countdown}>{frame.countdown}</div>
        ) : (
          <div className="parody" key={current}>{big}</div>
        )}
        {preview && upcoming && <div className="next">{upcoming}</div>}
      </section>

      <footer className="real" key={`r${current}`}>{small}</footer>

      {!started && videoId && (
        <button className="start" disabled={!ready} onClick={togglePause}>
          {ready ? "▶ Start" : "Loading video…"}
        </button>
      )}

      {message && <p className="toast">{message}</p>}

      <div className="controls">
        <button onClick={togglePause} title="Pause / play (Space)">{playing ? "❚❚ Pause" : "▶ Play"}</button>
        <button onClick={restart} title="Restart (R)">↺</button>
        <div className="nudge" title="Shift lyric timing (← / →)">
          <button onClick={() => nudge(-NUDGE)} aria-label="Lyrics later">−</button>
          <span>{offsetLabel}</span>
          <button onClick={() => nudge(+NUDGE)} aria-label="Lyrics earlier">+</button>
        </div>
        <button onClick={togglePreview} title="Show next line (P)">{preview ? "Preview on" : "Preview off"}</button>
        <button onClick={regenerate} disabled={regenerating} title="Write new parody lyrics">
          {regenerating ? "Writing…" : "↻ New lyrics"}
        </button>
        <button onClick={fullscreen} title="Full screen (F)">⛶</button>
      </div>
    </main>
  );
}
