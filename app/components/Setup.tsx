"use client";
// Steps 1-2 of the user flow: pick a song, pick a category, press Generate.
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, MAX_CUSTOM_CATEGORY, type Category } from "../../lib/categories";
import { parseYouTubeId } from "../../lib/youtube";

export type SetupChoice = { songId: number; category: string; videoId?: string };
type Song = { id: number; title: string; artist: string; album: string | null; duration: number };

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export default function Setup({ onGo, error }: { onGo: (c: SetupChoice) => void; error?: string }) {
  const [query, setQuery] = useState("");
  const [songs, setSongs] = useState<Song[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [song, setSong] = useState<Song | null>(null);

  const [filter, setFilter] = useState("");
  const [group, setGroup] = useState<Category | null>(null); // a category with sub-choices
  const [category, setCategory] = useState("");
  const [videoLink, setVideoLink] = useState("");

  // Search LRCLIB 350ms after the user stops typing.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setSongs([]); return; }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setSongs(data);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setSearchError("Song search failed. Check the connection and try again.");
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [query]);

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? CATEGORIES.filter((c) => c.name.toLowerCase().includes(f) || c.subs?.some((s) => s.toLowerCase().includes(f))) : CATEGORIES;
  }, [filter]);

  const videoId = videoLink.trim() ? parseYouTubeId(videoLink) : undefined;
  const ready = song && category.trim() && videoId !== null;

  function pick(c: Category) {
    if (c.subs) { setGroup(c); setCategory(""); }
    else { setGroup(null); setCategory(c.name); }
  }

  return (
    <main className="setup">
      <header>
        <h1>Parody Karaoke</h1>
        <p>Pick a song and a theme. We write new lyrics that fit the tune.</p>
      </header>

      {error && <p className="error">{error}</p>}

      <section>
        <h2><span>1</span> Song</h2>
        {song ? (
          <div className="picked">
            <div>
              <strong>{song.title}</strong> · {song.artist} <small>{fmt(song.duration)}</small>
            </div>
            <button className="link" onClick={() => setSong(null)}>Change</button>
          </div>
        ) : (
          <>
            <input
              autoFocus
              placeholder="Search by title or artist, e.g. zombie cranberries"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {searching && <p className="hint">Searching…</p>}
            {searchError && <p className="error">{searchError}</p>}
            {!searching && query.trim().length >= 2 && songs.length === 0 && !searchError && (
              <p className="hint">No songs with timed lyrics found.</p>
            )}
            <ul className="results">
              {songs.map((s) => (
                <li key={s.id}>
                  <button onClick={() => setSong(s)}>
                    <strong>{s.title}</strong>
                    <span>{s.artist}{s.album ? ` · ${s.album}` : ""}</span>
                    <small>{fmt(s.duration)}</small>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section>
        <h2><span>2</span> Category</h2>
        <div className="row">
          <input placeholder="Filter categories…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <input
            placeholder="…or type your own"
            maxLength={MAX_CUSTOM_CATEGORY}
            value={group || CATEGORIES.some((c) => c.name === category) ? "" : category}
            onChange={(e) => { setGroup(null); setCategory(e.target.value); }}
          />
        </div>
        <div className="chips">
          {shown.map((c) => (
            <button
              key={c.name}
              className={`chip ${c.name === "POOP VERSION" ? "poop-chip" : ""} ${category === c.name || group?.name === c.name ? "on" : ""}`}
              onClick={() => pick(c)}
            >
              {c.name === "POOP VERSION" ? "💩 POOP VERSION" : c.name}
              {c.subs && " ▸"}
            </button>
          ))}
        </div>
        {group && (
          <div className="subs">
            <p>{group.name}:</p>
            <div className="chips">
              {group.subs!.map((s) => {
                const full = `${group.name}: ${s}`;
                return (
                  <button key={s} className={`chip ${category === full ? "on" : ""}`} onClick={() => setCategory(full)}>{s}</button>
                );
              })}
            </div>
          </div>
        )}
        {category && <p className="hint">Theme: <strong>{category}</strong></p>}
      </section>

      <section>
        <h2><span>3</span> Video <small>(optional)</small></h2>
        <input
          placeholder="Paste a YouTube karaoke link to use a specific video"
          value={videoLink}
          onChange={(e) => setVideoLink(e.target.value)}
        />
        {videoId === null && <p className="error">That doesn’t look like a YouTube link.</p>}
      </section>

      <button
        className="go"
        disabled={!ready}
        onClick={() => song && onGo({ songId: song.id, category: category.trim(), videoId: videoId ?? undefined })}
      >
        Generate 🎤
      </button>
    </main>
  );
}
