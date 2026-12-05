import {
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
  TextAlignStart,
  Timer,
  WholeWord,
} from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import type { ArtistInfo } from "../../entities/artist/model";
import { useArtist } from "../../entities/artist/queries";
import type { LyricsData } from "../../entities/song/model";
import { useLyrics, useNowPlaying, usePlayerControl } from "../../entities/song/queries";
import { SourceLink } from "../../shared/ui/SourceLink";
import { YouTubeVideo } from "../../shared/ui/YouTubeVideo";
import { ErrorBox } from "../../shared/ui/ui";
import { ArtistCard } from "../../widgets/artist-info/ArtistCard";
import { Lyrics } from "../../widgets/lyrics/Lyrics";
import { PlayerBar } from "../../widgets/player-bar/PlayerBar";
import { SongInfo } from "../../widgets/song-info/SongInfo";

// Check this long after the song should have ended, so Spotify has moved to the next one.
const SONG_END_GRACE_MS = 800;
const TICK_MS = 200;
export function NowPlayingPage() {
  const nowPlaying = useNowPlaying();
  const np = nowPlaying.data ?? null;
  const receivedAt = nowPlaying.dataUpdatedAt;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(tick);
  }, []);

  const shown = np && !np.hidden ? np : null;
  const track = shown?.track ?? null;

  // Show the next song when this one ends instead of waiting for the next poll.
  const playing = shown?.is_playing ?? false;
  const remainingMs = track && shown ? track.duration_ms - shown.progress_ms : null;
  const { refetch } = nowPlaying;
  useEffect(() => {
    if (!playing || remainingMs === null) {
      return;
    }
    const id = setTimeout(() => void refetch(), Math.max(0, remainingMs) + SONG_END_GRACE_MS);
    return () => clearTimeout(id);
  }, [playing, remainingMs, receivedAt, refetch]);

  const lyrics = useLyrics(track?.id ?? null);

  // Genres and facts describe the artist (MusicBrainz has few genres per song), so look them up per first artist.
  const artist = useArtist(track?.artists[0] ?? null);
  const shownArtist = artist.data ?? null;
  const shownGenres = shownArtist?.genres ?? [];

  // Genius knows when the song first came out; Spotify's year is the edition playing.
  const genius = lyrics.data?.released ?? null;
  // Genius sometimes dates a later single; the album playing then is the earliest release we know of.
  const released = genius && (!track?.year || genius.year < track.year) ? genius : null;

  const { control: act, mutation: action } = usePlayerControl();
  // A failed tap shows until the next poll, like a failed poll does.
  const actionError = action.error && action.submittedAt >= receivedAt ? action.error.message : "";
  const error = nowPlaying.error?.message || actionError;

  const seek = (ms: number) => act("/api/seek", { position_ms: Math.max(0, Math.round(ms)) });

  // Space plays and pauses, like in a music app, unless the key belongs to a field or button that has focus.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (
      e.code !== "Space" ||
      e.repeat ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      target.closest("input, textarea, select, button, a, summary, [contenteditable]")
    ) {
      return;
    }
    e.preventDefault(); // instead of scrolling the page
    if (shown && !action.isPending) {
      void act("/api/player/play-pause");
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Spotify reports the position at poll time; count forward from there so lyrics move smoothly.
  const position = shown
    ? Math.min(
        shown.progress_ms + (shown.is_playing ? now - receivedAt : 0),
        track?.duration_ms ?? Infinity,
      )
    : 0;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 pt-4 pb-24 sm:py-6">
      {error && <ErrorBox message={error} />}

      {np && (
        <PlayerBar
          np={np}
          positionMs={position}
          genres={np.hidden ? [] : shownGenres}
          released={released}
          busy={action.isPending}
          onAct={act}
          onSeek={(ms) => void seek(ms)}
        />
      )}

      {shown && track && lyrics.isPending && (
        <p className="text-center text-sm text-zinc-500">Looking up lyrics…</p>
      )}
      {shown && track && lyrics.error && <ErrorBox message={lyrics.error.message} />}
      {shown && track && lyrics.data && (
        <SongLyrics
          key={track.id}
          trackId={track.id}
          data={{ ...lyrics.data, released }}
          artist={shownArtist}
          search={`${track.artists[0] ?? ""} ${track.name}`}
          positionMs={position}
          onSeek={seek}
        />
      )}
    </main>
  );
}

const OFFSET_STEP_MS = 500;

// LRCLIB lyrics sometimes run early or late; a per-song shift, kept in this browser.
function useLyricsOffset(trackId: string) {
  const key = `lyrics-offset:${trackId}`;
  const [offset, setOffset] = useState(() => Number(localStorage.getItem(key)) || 0);
  const change = (ms: number) => {
    setOffset(ms);
    if (ms) {
      localStorage.setItem(key, String(ms));
    } else {
      localStorage.removeItem(key);
    }
  };
  return [offset, change] as const;
}

const BY_WORD_KEY = "lyrics-by-word";

// The pill both lyrics controls sit in, styled like the page tabs.
const PILL = "flex items-center rounded-full bg-white/5 p-1 ring-1 ring-white/10";
const SEGMENT =
  "flex h-8 items-center gap-1.5 rounded-full px-3 font-semibold transition disabled:cursor-default";

// Lines or Words: how the line being sung lights up, for songs with word times. Kept in this browser.
function HighlightToggle({
  byWord,
  onChange,
}: {
  byWord: boolean;
  onChange: (on: boolean) => void;
}) {
  const option = (on: boolean, Icon: LucideIcon, label: string) => (
    <button
      type="button"
      aria-pressed={byWord === on}
      title={label}
      onClick={() => onChange(on)}
      className={`${SEGMENT} ${byWord === on ? "bg-white/15 text-white" : "text-zinc-400 hover:text-zinc-200"}`}
    >
      <Icon className="size-4" />
      {/* Icons alone on a phone, so both pills fit one row. */}
      <span className="sr-only sm:not-sr-only">{label}</span>
    </button>
  );
  return (
    <div className={PILL} role="group" aria-label="Highlight the song by">
      {option(false, TextAlignStart, "Lines")}
      {option(true, WholeWord, "Words")}
    </div>
  );
}

// ‹ and › move the lyrics earlier or later against the song (left is earlier, like a timeline); the middle shows
// the shift and resets it.
function OffsetControl({ offset, onChange }: { offset: number; onChange: (ms: number) => void }) {
  const step = (sign: 1 | -1, Icon: LucideIcon, label: string) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => onChange(offset + sign * OFFSET_STEP_MS)}
      className={`${SEGMENT} px-2 text-zinc-300 hover:bg-white/10 hover:text-white`}
    >
      <Icon className="size-4" />
    </button>
  );
  const shift = `${Math.abs(offset / 1000)} s ${offset > 0 ? "early" : "late"}`;
  return (
    <div className={PILL} role="group" aria-label="Lyrics timing">
      {step(1, ChevronLeft, "Show lyrics earlier")}
      <button
        type="button"
        title={offset === 0 ? "Lyrics timing" : "Reset timing"}
        disabled={offset === 0}
        onClick={() => onChange(0)}
        className={`${SEGMENT} min-w-28 justify-center tabular-nums ${offset === 0 ? "text-zinc-400" : "bg-white/15 text-white hover:bg-white/20"}`}
      >
        <Timer className="size-4" />
        {offset === 0 ? "In sync" : shift}
      </button>
      {step(-1, ChevronRight, "Show lyrics later")}
    </div>
  );
}

// The lyrics card with the song's facts above the lines, and its video and sources below.
function SongLyrics({
  trackId,
  data,
  artist,
  search,
  positionMs,
  onSeek,
}: {
  trackId: string;
  data: LyricsData;
  artist: ArtistInfo | null;
  // What to look for on YouTube when Genius knows no playable video.
  search: string;
  positionMs: number;
  onSeek: (ms: number) => void;
}) {
  const video = data.youtube_id;
  // Positive: lyrics show ahead of the song; a tapped line seeks back by the same amount.
  const [offset, setOffset] = useLyricsOffset(trackId);
  const hasWords = data.lines.some((line) => line.words?.length);
  const [byWord, setByWord] = useState(() => localStorage.getItem(BY_WORD_KEY) !== "off");
  const changeByWord = (on: boolean) => {
    setByWord(on);
    localStorage.setItem(BY_WORD_KEY, on ? "on" : "off");
  };
  return (
    <>
      {/* About the song and its artist, apart from the lyrics; side by side from tablet width. */}
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <SongInfo data={data} />
        {artist && <ArtistCard artist={artist} />}
      </div>
      <Lyrics
        data={data}
        positionMs={positionMs + offset}
        onSeek={(ms) => onSeek(ms - offset)}
        byWord={byWord}
        controls={
          data.synced && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {hasWords && <HighlightToggle byWord={byWord} onChange={changeByWord} />}
              <OffsetControl offset={offset} onChange={setOffset} />
            </div>
          )
        }
        after={
          <>
            {video && <YouTubeVideo id={video} />}
            <div className="flex flex-wrap gap-4">
              {data.genius_url && (
                <SourceLink href={data.genius_url} source="genius" label="This song on Genius" />
              )}
              {data.lrclib_url && (
                <SourceLink href={data.lrclib_url} source="lrclib" label="Lyrics on LRCLIB" />
              )}
              {video ? (
                <SourceLink
                  href={`https://www.youtube.com/watch?v=${video}`}
                  source="youtube"
                  label="Video on YouTube"
                />
              ) : (
                <SourceLink
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(search)}`}
                  source="youtube"
                  label="Search on YouTube"
                />
              )}
            </div>
          </>
        }
      />
    </>
  );
}
