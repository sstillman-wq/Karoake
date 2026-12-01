"use client";
// The whole app is one page with three steps: Setup -> Loading -> Sing.
import { useState } from "react";
import Setup, { type SetupChoice } from "./components/Setup";
import Sing from "./components/Sing";
import * as store from "../lib/storage";
import type { Track, VideoChoice } from "../lib/storage";
import { json, fetchParody } from "../lib/api";

type Step =
  | { step: "setup"; error?: string }
  | { step: "loading"; status: string[] }
  | { step: "sing"; track: Track; parody: string[]; category: string; video: VideoChoice };

export default function Home() {
  const [state, setState] = useState<Step>({ step: "setup" });

  // Step 3 of the user flow: fetch lyrics, find the video, write the parody.
  async function prepare(choice: SetupChoice) {
    const status: string[] = [];
    const log = (s: string) => { status.push(s); setState({ step: "loading", status: [...status] }); };
    try {
      log("Fetching timed lyrics…");
      let track = store.getTrack(choice.songId);
      if (!track) {
        track = await json<Track>(await fetch(`/api/track?id=${choice.songId}`));
        store.saveTrack(track);
      }

      log("Finding a karaoke video…");
      let video: VideoChoice | null = choice.videoId ? { ids: [choice.videoId], index: 0 } : store.getVideo(track.id);
      if (!video) {
        const q = new URLSearchParams({ title: track.title, artist: track.artist });
        const { ids } = await json<{ ids: string[] }>(await fetch(`/api/video?${q}`));
        video = { ids, index: 0 };
        if (ids.length) store.saveVideo(track.id, video);
      } else if (choice.videoId) {
        store.saveVideo(track.id, video);
      }

      let parody = store.getParody(track.id, choice.category);
      if (parody && parody.length === track.lines.length) {
        log("Loaded saved parody ✓");
      } else {
        log(`Writing “${choice.category}” lyrics…`);
        parody = await fetchParody(track, choice.category);
      }

      setState({ step: "sing", track, parody, category: choice.category, video });
    } catch (e) {
      setState({ step: "setup", error: (e as Error).message });
    }
  }

  if (state.step === "loading") {
    return (
      <main className="loading">
        <div className="spinner" aria-hidden />
        <ul>
          {state.status.map((s, i) => (
            <li key={i} className={i < state.status.length - 1 ? "done" : ""}>{s}</li>
          ))}
        </ul>
      </main>
    );
  }

  if (state.step === "sing") {
    return (
      <Sing
        track={state.track}
        parody={state.parody}
        category={state.category}
        video={state.video}
        onBack={() => setState({ step: "setup" })}
        onParody={(parody) => setState({ ...state, parody })}
        onVideo={(video) => { store.saveVideo(state.track.id, video); setState({ ...state, video }); }}
      />
    );
  }

  return <Setup onGo={prepare} error={state.error} />;
}
