import { useCallback, useEffect, useState } from "react";
import type { ArtistInfo } from "../../entities/artist/model";
import type { LyricsData, NowPlayingState } from "../../entities/song/model";
import { api, ApiError, type Body } from "../../shared/api/client";
import { SourceLink } from "../../shared/ui/SourceLink";
import { YouTubeVideo } from "../../shared/ui/YouTubeVideo";
import { ErrorBox } from "../../shared/ui/ui";
import { ArtistCard } from "../../widgets/artist-info/ArtistCard";
import { Lyrics } from "../../widgets/lyrics/Lyrics";
import { PlayerBar } from "../../widgets/player-bar/PlayerBar";
import { SongInfo } from "../../widgets/song-info/SongInfo";

// Progress is counted locally, so polling only has to notice changes made elsewhere (another song, a pause,
// a seek from a phone). Own taps refresh straight away, and a song's end triggers its own check below.
const POLL_MS = 3500;
// Check this long after the song should have ended, so Spotify has moved to the next one.
const SONG_END_GRACE_MS = 800;
const TICK_MS = 200;
const GENRE_RETRY_MS = 5000;

export function NowPlayingPage() {
  const [np, setNp] = useState<NowPlayingState | null>(null);
  const [receivedAt, setReceivedAt] = useState(0);
  const [now, setNow] = useState(() => performance.now());
  const [loggedOut, setLoggedOut] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // The last finished lookup; a different track id than the playing one means it's still loading.
  const [lyrics, setLyrics] = useState<{
    trackId: string;
    data: LyricsData | null;
    error: string;
  } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api<NowPlayingState>("/api/now-playing");
      setNp(data);
      setReceivedAt(performance.now());
      setLoggedOut(false);
      setError("");
    } catch (error_) {
      if (error_ instanceof ApiError && error_.status === 503) {
        setLoggedOut(true);
      } else {
        setError((error_ as Error).message);
      }
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const poll = setInterval(() => !document.hidden && void refresh(), POLL_MS);
    const tick = setInterval(() => setNow(performance.now()), TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  const shown = np && !np.hidden ? np : null;
  const track = shown?.track ?? null;
  const trackId = track?.id ?? null;

  // Show the next song when this one ends instead of waiting for the next poll.
  const playing = shown?.is_playing ?? false;
  const remainingMs = track && shown ? track.duration_ms - shown.progress_ms : null;
  useEffect(() => {
    if (!playing || remainingMs === null) {
      return;
    }
    const id = setTimeout(refresh, Math.max(0, remainingMs) + SONG_END_GRACE_MS);
    return () => clearTimeout(id);
  }, [playing, remainingMs, receivedAt, refresh]);

  useEffect(() => {
    if (!trackId) {
      return;
    }
    let cancelled = false;
    api<LyricsData>(`/api/lyrics?track_id=${trackId}`)
      .then((data) => !cancelled && setLyrics({ trackId, data, error: "" }))
      .catch(
        (error_: Error) => !cancelled && setLyrics({ trackId, data: null, error: error_.message }),
      );
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  // Genres and facts describe the artist (MusicBrainz has few genres per song), so look them up per first artist.
  const artist = track?.artists[0] ?? null;
  const [artistInfo, setArtistInfo] = useState<ArtistInfo | null>(null);
  useEffect(() => {
    if (!artist) {
      return;
    }
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout>;
    const load = (triesLeft: number) =>
      api<ArtistInfo>(`/api/artist?name=${encodeURIComponent(artist)}`)
        .then((d) => !cancelled && setArtistInfo(d))
        // MusicBrainz fails now and then; try again a few times, then go without genres.
        .catch(
          () =>
            !cancelled &&
            triesLeft > 0 &&
            (retry = setTimeout(() => load(triesLeft - 1), GENRE_RETRY_MS)),
        );
    void load(3);
    return () => {
      cancelled = true;
      clearTimeout(retry);
    };
  }, [artist]);
  const shownArtist = artistInfo && artistInfo.name === artist ? artistInfo : null;
  const shownGenres = shownArtist?.genres ?? [];

  // Genius knows when the song first came out; Spotify's year is the edition playing.
  const genius = lyrics?.trackId === trackId ? (lyrics?.data?.released ?? null) : null;
  // Genius sometimes dates a later single; the album playing then is the earliest release we know of.
  const released = genius && (!track?.year || genius.year < track.year) ? genius : null;

  async function act(path: string, body: Body = {}): Promise<boolean> {
    setBusy(true);
    try {
      await api(path, body);
      await refresh();
      return true;
    } catch (error_) {
      setError((error_ as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function seek(ms: number) {
    // Show the new position straight away; Spotify can report the old one for a moment.
    setNp((cur) => (cur && !cur.hidden ? { ...cur, progress_ms: ms } : cur));
    setReceivedAt(performance.now());
    await act("/api/seek", { position_ms: Math.max(0, Math.round(ms)) });
  }

  // Spotify reports the position at poll time; count forward from there so lyrics move smoothly.
  const position = shown
    ? Math.min(
        shown.progress_ms + (shown.is_playing ? now - receivedAt : 0),
        track?.duration_ms ?? Infinity,
      )
    : 0;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      {loggedOut && (
        <ErrorBox
          message={
            <>
              The server isn’t logged in to Spotify.{" "}
              <a href="/api/login" className="underline">
                Log in
              </a>{" "}
              (only works from 127.0.0.1).
            </>
          }
        />
      )}
      {error && <ErrorBox message={error} />}

      {np && (
        <PlayerBar
          np={np}
          positionMs={position}
          genres={np.hidden ? [] : shownGenres}
          released={released}
          busy={busy}
          onAct={act}
          onSeek={(ms) => void seek(ms)}
        />
      )}

      {shown && track && lyrics?.trackId !== track.id && (
        <p className="text-center text-sm text-zinc-500">Looking up lyrics…</p>
      )}
      {shown && track && lyrics?.trackId === track.id && (
        <>
          {lyrics.error && <ErrorBox message={lyrics.error} />}
          {lyrics.data && (
            <SongLyrics
              key={track.id}
              data={{ ...lyrics.data, released }}
              artist={shownArtist}
              positionMs={position}
              onSeek={seek}
            />
          )}
        </>
      )}
    </main>
  );
}

// The lyrics card with the song's facts above the lines, and its video and sources below.
function SongLyrics({
  data,
  artist,
  positionMs,
  onSeek,
}: {
  data: LyricsData;
  artist: ArtistInfo | null;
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
          {(data.genius_url || data.lrclib_url || video) && (
            <div className="flex flex-wrap gap-4">
              {data.genius_url && (
                <SourceLink href={data.genius_url} source="genius" label="This song on Genius" />
              )}
              {data.lrclib_url && (
                <SourceLink href={data.lrclib_url} source="lrclib" label="Lyrics on LRCLIB" />
              )}
              {video && (
                <SourceLink
                  href={`https://www.youtube.com/watch?v=${video}`}
                  source="youtube"
                  label="Video on YouTube"
                />
              )}
            </div>
          )}
        </>
      }
    />
  );
}
