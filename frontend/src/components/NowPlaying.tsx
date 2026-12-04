import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, type ArtistInfo, type LyricsData, type NowPlayingState } from '../api'
import { DevicePicker } from './DevicePicker'
import { Lyrics } from './Lyrics'
import { Button, Card, ErrorBox } from './ui'

// Progress is counted locally, so polling only has to notice changes made elsewhere (another song, a pause,
// a seek from a phone). Own taps refresh straight away, and a song's end triggers its own check below.
const POLL_MS = 3500
// Check this long after the song should have ended, so Spotify has moved to the next one.
const SONG_END_GRACE_MS = 800
// Drawn icons: the ⏮ ⏭ characters are missing from many fonts.
const ICONS = {
  previous: 'M5 5h2v14H5zM19 5v14L8 12z',
  next: 'M17 5h2v14h-2zM5 5v14l11-7z',
  play: 'M7 4v16l13-8z',
  pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
  artist: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5z',
  album: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 13.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zm0-5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  year: 'M7 2h2v2h6V2h2v2h3v18H4V4h3zm-1 8v10h12V10z',
}

function Icon({ name, className = 'size-5' }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 fill-current ${className}`}>
      <path d={ICONS[name]} />
    </svg>
  )
}
const TICK_MS = 200
const GENRE_RETRY_MS = 5000

type GenreInfo = { summary: string; url: string | null }

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function NowPlaying() {
  const [np, setNp] = useState<NowPlayingState | null>(null)
  const [receivedAt, setReceivedAt] = useState(0)
  const [now, setNow] = useState(() => performance.now())
  const [loggedOut, setLoggedOut] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Where the progress slider is while it's being dragged; sent to Spotify on release.
  const [dragMs, setDragMs] = useState<number | null>(null)
  // The last finished lookup; a different track id than the playing one means it's still loading.
  const [lyrics, setLyrics] = useState<{ trackId: string; data: LyricsData | null; error: string } | null>(null)

  const refresh = useCallback(async () => {
    try {
      const data = await api<NowPlayingState>('/api/now-playing')
      setNp(data)
      setReceivedAt(performance.now())
      setLoggedOut(false)
      setError('')
    } catch (e) {
      if (e instanceof ApiError && e.status === 503) setLoggedOut(true)
      else setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    const first = setTimeout(refresh, 0)
    const poll = setInterval(() => !document.hidden && void refresh(), POLL_MS)
    const tick = setInterval(() => setNow(performance.now()), TICK_MS)
    return () => {
      clearTimeout(first)
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [refresh])

  const shown = np && !np.hidden ? np : null
  const track = shown?.track ?? null
  const trackId = track?.id ?? null

  // Show the next song when this one ends instead of waiting for the next poll.
  const playing = shown?.is_playing ?? false
  const remainingMs = track && shown ? track.duration_ms - shown.progress_ms : null
  useEffect(() => {
    if (!playing || remainingMs === null) return
    const id = setTimeout(refresh, Math.max(0, remainingMs) + SONG_END_GRACE_MS)
    return () => clearTimeout(id)
  }, [playing, remainingMs, receivedAt, refresh])

  useEffect(() => {
    if (!trackId) return
    let cancelled = false
    api<LyricsData>(`/api/lyrics?track_id=${trackId}`)
      .then((data) => !cancelled && setLyrics({ trackId, data, error: '' }))
      .catch((e: Error) => !cancelled && setLyrics({ trackId, data: null, error: e.message }))
    return () => {
      cancelled = true
    }
  }, [trackId])

  // Genres and facts describe the artist (MusicBrainz has few genres per song), so look them up per first artist.
  const artist = track?.artists[0] ?? null
  const [artistInfo, setArtistInfo] = useState<ArtistInfo | null>(null)
  useEffect(() => {
    if (!artist) return
    let cancelled = false
    let retry: ReturnType<typeof setTimeout>
    const load = (triesLeft: number) =>
      api<ArtistInfo>(`/api/artist?name=${encodeURIComponent(artist)}`)
        .then((d) => !cancelled && setArtistInfo(d))
        // MusicBrainz fails now and then; try again a few times, then go without genres.
        .catch(() => !cancelled && triesLeft > 0 && (retry = setTimeout(() => load(triesLeft - 1), GENRE_RETRY_MS)))
    void load(3)
    return () => {
      cancelled = true
      clearTimeout(retry)
    }
  }, [artist])
  const shownArtist = artistInfo && artistInfo.name === artist ? artistInfo : null
  const shownGenres = shownArtist?.genres ?? []

  // Tap a genre pill to read what the genre is; lookups are kept for the session.
  const [openGenre, setOpenGenre] = useState<string | null>(null)
  // null: Wikipedia has no article; 'error': the lookup failed, so tapping again retries.
  const [genreInfo, setGenreInfo] = useState<Record<string, GenreInfo | null | 'error'>>({})
  function toggleGenre(g: string) {
    const failed = genreInfo[g] === 'error'
    setOpenGenre(openGenre === g && !failed ? null : g)
    if (g in genreInfo && !failed) return
    setGenreInfo((cur) => {
      const next = { ...cur }
      delete next[g] // back to "Looking up…" while retrying
      return next
    })
    api<GenreInfo>(`/api/genre?name=${encodeURIComponent(g)}`)
      .then((d) => setGenreInfo((cur) => ({ ...cur, [g]: d })))
      .catch((e) => setGenreInfo((cur) => ({ ...cur, [g]: e instanceof ApiError && e.status === 404 ? null : 'error' })))
  }
  const openInfo = openGenre ? genreInfo[openGenre] : undefined

  // Genius knows when the song first came out; Spotify's year is the edition playing.
  const genius = lyrics?.trackId === trackId ? (lyrics?.data?.released ?? null) : null
  // Genius sometimes dates a later single; the album playing then is the earliest release we know of.
  const released = genius && (!track?.year || genius.year < track.year) ? genius : null
  const firstYear = released?.year ?? null

  async function act(path: string, body: object = {}): Promise<boolean> {
    setBusy(true)
    try {
      await api(path, body)
      await refresh()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function seek(ms: number) {
    // Show the new position straight away; Spotify can report the old one for a moment.
    setNp((cur) => (cur && !cur.hidden ? { ...cur, progress_ms: ms } : cur))
    setReceivedAt(performance.now())
    await act('/api/seek', { position_ms: Math.max(0, Math.round(ms)) })
  }

  function commitDrag() {
    if (dragMs === null) return
    void seek(dragMs)
    setDragMs(null)
  }

  // Spotify reports the position at poll time; count forward from there so lyrics move smoothly.
  const position = shown
    ? Math.min(shown.progress_ms + (shown.is_playing ? now - receivedAt : 0), track?.duration_ms ?? Infinity)
    : 0

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      {loggedOut && (
        <ErrorBox
          message={
            <>
              The server isn’t logged in to Spotify.{' '}
              <a href="/api/login" className="underline">
                Log in
              </a>{' '}
              (only works from 127.0.0.1).
            </>
          }
        />
      )}
      {error && <ErrorBox message={error} />}

      {np && (
        // Stays at the top while the lyrics scroll under it.
        <Card className="sticky top-2 z-10 flex flex-col gap-3 bg-zinc-900! p-3" pad={false}>
          <div className="flex items-center gap-3">
            {track?.image ? (
              <img src={track.image} alt="" className="size-16 shrink-0 rounded-xl object-cover" />
            ) : (
              <div className="size-16 shrink-0 rounded-xl bg-white/5" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">
                {np.hidden ? 'A round is in progress' : (track?.name ?? 'Nothing playing')}
              </p>
              {track && !np.hidden ? (
                // Icons tell artist, album and year apart; the hidden labels say it for screen readers.
                <dl className="flex min-w-0 items-center gap-3 text-sm">
                  <div title="Artists" className="flex min-w-0 items-center gap-1 text-zinc-200">
                    <dt className="sr-only">Artists</dt>
                    <Icon name="artist" className="size-3.5 text-zinc-500" />
                    <dd className="truncate">{track.artists.join(', ')}</dd>
                  </div>
                  <div title="Album" className="flex min-w-0 items-center gap-1 text-zinc-400">
                    <dt className="sr-only">Album</dt>
                    <Icon name="album" className="size-3.5 text-zinc-500" />
                    <dd className="truncate">{track.album}</dd>
                  </div>
                  {(firstYear ?? track.year) && (
                    <div
                      title={
                        firstYear && firstYear !== track.year
                          ? `First released ${released?.date ?? firstYear}; this edition ${track.year}`
                          : 'Released'
                      }
                      className="flex shrink-0 items-center gap-1 text-zinc-400 tabular-nums"
                    >
                      <dt className="sr-only">Released</dt>
                      <Icon name="year" className="size-3.5 text-zinc-500" />
                      <dd>
                        {firstYear ?? track.year}
                        {firstYear && track.year && firstYear !== track.year && (
                          <span className="text-zinc-500"> · edition {track.year}</span>
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="truncate text-sm text-zinc-400">
                  {np.hidden ? 'The song shows up again once the answer is revealed' : 'Start Spotify on any device'}
                </p>
              )}
              {!np.hidden && shownGenres.length > 0 && (
                <ul aria-label="Genres" className="mt-1.5 flex flex-wrap gap-1.5 overflow-hidden">
                  {shownGenres.map((g) => (
                    <li key={g}>
                      <button
                        type="button"
                        aria-expanded={openGenre === g}
                        aria-controls="genre-info"
                        title="What is this genre?"
                        onClick={() => toggleGenre(g)}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 transition ${openGenre === g ? 'bg-fuchsia-400 text-fuchsia-950 ring-fuchsia-300' : 'bg-fuchsia-400/15 text-fuchsia-200 ring-fuchsia-400/30 hover:bg-fuchsia-400/25'}`}
                      >
                        {g}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {shown && (
              <div className="flex shrink-0 gap-1">
                <Button variant="ghost" className="grid size-10 place-items-center p-0!" disabled={busy} onClick={() => act('/api/player/previous')} aria-label="Previous">
                  <Icon name="previous" />
                </Button>
                <Button className="grid size-10 place-items-center p-0!" disabled={busy} onClick={() => act('/api/player/play-pause')} aria-label={shown.is_playing ? 'Pause' : 'Play'}>
                  <Icon name={shown.is_playing ? 'pause' : 'play'} />
                </Button>
                <Button variant="ghost" className="grid size-10 place-items-center p-0!" disabled={busy} onClick={() => act('/api/player/next')} aria-label="Next">
                  <Icon name="next" />
                </Button>
              </div>
            )}
          </div>

          {openGenre && shownGenres.includes(openGenre) && (
            <div id="genre-info" role="region" aria-label={`About ${openGenre}`} className="rounded-2xl bg-fuchsia-400/10 p-3 text-sm ring-1 ring-fuchsia-400/20">
              {openInfo === undefined ? (
                <p className="text-zinc-400">Looking up {openGenre}…</p>
              ) : openInfo === null ? (
                <p className="text-zinc-400">No Wikipedia article found for {openGenre}.</p>
              ) : openInfo === 'error' ? (
                <p className="text-zinc-400">Couldn’t reach Wikipedia. Tap the genre again to retry.</p>
              ) : (
                <>
                  <p className="line-clamp-4 leading-relaxed text-zinc-200">{openInfo.summary}</p>
                  {openInfo.url && (
                    <a href={openInfo.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-fuchsia-300 underline">
                      Read more on Wikipedia
                    </a>
                  )}
                </>
              )}
            </div>
          )}

          {track && (
            <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
              <span>{clock(dragMs ?? position)}</span>
              <input
                type="range"
                min={0}
                max={track.duration_ms}
                step={1000}
                value={dragMs ?? position}
                disabled={busy}
                aria-label="Position in the song"
                aria-valuetext={clock(dragMs ?? position)}
                onChange={(e) => setDragMs(Number(e.target.value))}
                onPointerUp={commitDrag}
                onKeyUp={commitDrag}
                onBlur={commitDrag}
                className="h-1 flex-1 cursor-pointer accent-emerald-400"
              />
              <span>{clock(track.duration_ms)}</span>
            </div>
          )}

          {shown && (
            <DevicePicker current={shown.device} busy={busy} onSelect={(deviceId) => act('/api/transfer', { device_id: deviceId })} />
          )}
        </Card>
      )}

      {shown && track && lyrics?.trackId !== track.id && (
        <p className="text-center text-sm text-zinc-500">Looking up lyrics…</p>
      )}
      {shown && track && lyrics?.trackId === track.id && (
        <>
          {lyrics.error && <ErrorBox message={lyrics.error} />}
          {lyrics.data && <Lyrics key={track.id} data={{ ...lyrics.data, released }} artist={shownArtist} positionMs={position} onSeek={seek} />}
        </>
      )}
    </main>
  )
}
