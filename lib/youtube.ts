// Browser-only: YouTube IFrame Player API loader and link parsing.

/** Accepts a full YouTube URL, a youtu.be link, a /shorts/ or /embed/ link, or a bare 11-char ID. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

// Minimal types for the parts of the IFrame API we use.
export type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  loadVideoById(id: string): void;
  cueVideoById(id: string): void;
  destroy(): void;
};
declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement | string, opts: unknown) => YTPlayer; PlayerState: Record<string, number> };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const PLAYING = 1; // YT.PlayerState.PLAYING
export const EMBED_BLOCKED = [100, 101, 150]; // removed / owner disallows embedding

let loading: Promise<void> | null = null;

/** Loads https://www.youtube.com/iframe_api once and resolves when window.YT is ready. */
export function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(); };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  });
  return loading;
}
