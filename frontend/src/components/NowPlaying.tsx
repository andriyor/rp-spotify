import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, type LyricsData, type NowPlayingState } from '../api'
import { DevicePicker } from './DevicePicker'
import { Lyrics } from './Lyrics'
import { Button, Card, ErrorBox } from './ui'

const POLL_MS = 1500
// Drawn icons: the ⏮ ⏭ characters are missing from many fonts.
const ICONS = {
  previous: 'M6 5h2v14H6zM20 5v14L9 12z',
  next: 'M16 5h2v14h-2zM4 5v14l11-7z',
  play: 'M7 4v16l13-8z',
  pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
}

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="mx-auto size-5 fill-current">
      <path d={ICONS[name]} />
    </svg>
  )
}
const TICK_MS = 200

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

      {np?.hidden && (
        <Card>
          <p className="font-semibold">A round is in progress</p>
          <p className="text-sm text-zinc-400">The song and its lyrics show up again once the answer is revealed.</p>
        </Card>
      )}

      {shown && (
        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            {track?.image ? (
              <img src={track.image} alt="" className="size-20 shrink-0 rounded-2xl object-cover" />
            ) : (
              <div className="size-20 shrink-0 rounded-2xl bg-white/5" />
            )}
            <div className="min-w-0">
              <p className="truncate text-xl font-bold">{track?.name ?? 'Nothing playing'}</p>
              <p className="truncate text-zinc-400">{track ? track.artists.join(', ') : 'Start Spotify on any device'}</p>
              {track && <p className="truncate text-sm text-zinc-500">{track.album}</p>}
            </div>
          </div>

          {track && (
            <div className="flex flex-col gap-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-emerald-400"
                  style={{ width: `${(100 * position) / track.duration_ms}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-zinc-500 tabular-nums">
                <span>{clock(position)}</span>
                <span>{clock(track.duration_ms)}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => act('/api/player/previous')} aria-label="Previous">
              <Icon name="previous" />
            </Button>
            <Button disabled={busy} onClick={() => act('/api/player/play-pause')} aria-label={shown.is_playing ? 'Pause' : 'Play'}>
              <Icon name={shown.is_playing ? 'pause' : 'play'} />
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => act('/api/player/next')} aria-label="Next">
              <Icon name="next" />
            </Button>
          </div>

          <DevicePicker
            current={shown.device}
            busy={busy}
            onSelect={(deviceId) => act('/api/transfer', { device_id: deviceId })}
          />
        </Card>
      )}

      {shown && track && lyrics?.trackId !== track.id && (
        <p className="text-center text-sm text-zinc-500">Looking up lyrics…</p>
      )}
      {shown && track && lyrics?.trackId === track.id && (
        <>
          {lyrics.error && <ErrorBox message={lyrics.error} />}
          {lyrics.data && <Lyrics key={track.id} data={lyrics.data} positionMs={position} />}
        </>
      )}
    </main>
  )
}
