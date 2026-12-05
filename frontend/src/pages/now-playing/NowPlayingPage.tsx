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

// The lyrics card with the song's facts above the lines, and its video and sources below.
function SongLyrics({
  data,
  artist,
  search,
  positionMs,
  onSeek,
}: {
  data: LyricsData;
  artist: ArtistInfo | null;
  // What to look for on YouTube when Genius knows no playable video.
  search: string;
  positionMs: number;
  onSeek: (ms: number) => void;
}) {
  const video = data.youtube_id;
  return (
    <Lyrics
      data={data}
      positionMs={positionMs}
      onSeek={onSeek}
      before={
        <>
          <SongInfo data={data} />
          {artist && <ArtistCard artist={artist} />}
        </>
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
  );
}
