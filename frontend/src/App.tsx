import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api, ApiError, CLAIM_TEXT, claimPoints, pointsAt, type Claim, type Device, type GameState, type Track } from './api'
import './App.css'

const ID_KEY = 'playerId'
const NAME_KEY = 'playerName'
const POLL_MS = 1000
const CLAIMS: [Claim, string][] = [
  ['title', 'Title'],
  ['artist', 'Artist'],
  ['both', 'Both'],
]

export default function App() {
  const [playerId, setPlayerId] = useState(() => localStorage.getItem(ID_KEY))
  const [game, setGame] = useState<{ state: GameState; receivedAt: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => performance.now())

  // The server lost this player (e.g. it restarted): rejoin with the saved name, else show the join form.
  const forget = useCallback(async () => {
    localStorage.removeItem(ID_KEY)
    const name = localStorage.getItem(NAME_KEY)
    if (name) {
      try {
        const { player_id } = await api<{ player_id: string }>('/api/join', { name })
        localStorage.setItem(ID_KEY, player_id)
        setPlayerId(player_id)
        return
      } catch {
        // fall back to the join form, prefilled with the saved name
      }
    }
    setPlayerId(null)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const state = await api<GameState>(`/api/state?player_id=${encodeURIComponent(playerId ?? '')}`)
      setGame({ state, receivedAt: performance.now() })
      const me = state.players.find((p) => p.you)
      if (me) localStorage.setItem(NAME_KEY, me.name)
      else if (playerId) forget()
    } catch {
      // keep the last state; the next poll retries
    }
  }, [playerId, forget])

  useEffect(() => {
    const first = setTimeout(refresh, 0)
    const id = setInterval(refresh, POLL_MS)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [refresh])

  const playing = game?.state.phase === 'playing'
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setNow(performance.now()), 200)
    return () => clearInterval(id)
  }, [playing])

  async function act(path: string, body: object = {}): Promise<boolean> {
    setBusy(true)
    setError('')
    try {
      await api(path, { player_id: playerId, ...body })
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) forget()
      else setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
      refresh()
    }
  }

  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    try {
      const name = String(new FormData(e.currentTarget).get('name'))
      const { player_id } = await api<{ player_id: string }>('/api/join', { name })
      localStorage.setItem(ID_KEY, player_id)
      localStorage.setItem(NAME_KEY, name.trim())
      setPlayerId(player_id)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function setPlaylist(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    if (await act('/api/playlist', { url: String(new FormData(form).get('url')) })) form.reset()
  }

  if (!game) return <main>Loading…</main>
  const s = game.state

  if (!playerId)
    return (
      <main>
        <h1>Music guesser</h1>
        <form onSubmit={join}>
          <label htmlFor="name">Your name</label>
          <input
            id="name"
            name="name"
            maxLength={20}
            required
            autoFocus
            defaultValue={localStorage.getItem(NAME_KEY) ?? ''}
          />
          <button type="submit">Join</button>
        </form>
        {error && <p role="alert" className="error">{error}</p>}
      </main>
    )

  const elapsed = playing ? Math.min(s.elapsed + (now - game.receivedAt) / 1000, s.config.round_seconds) : s.elapsed
  const points = pointsAt(elapsed, s.config)
  const canJudge = !s.is_buzzer || s.players.length === 1
  const between = s.phase === 'idle' || s.phase === 'revealed'

  return (
    <main>
      <header>
        <h1>Music guesser</h1>
        <p className="muted">
          {s.playlist ? `Playlist: ${s.playlist}` : 'No playlist yet'}
          {s.round > 0 && ` · Round ${s.round}`}
        </p>
      </header>

      {!s.spotify_ready && (
        <p role="alert" className="error">
          The server isn't logged in to Spotify. <a href="/api/login">Log in</a> (only works from 127.0.0.1).
        </p>
      )}

      <section className="stage" aria-live="polite">
        {s.phase === 'idle' && (
          <>
            <p>{s.playlist ? 'Ready when you are.' : 'Paste a playlist link below to start.'}</p>
            {s.playlist && (
              <button onClick={() => act('/api/next')} disabled={busy}>
                {busy ? 'Starting…' : 'Play a song'}
              </button>
            )}
          </>
        )}

        {s.phase === 'playing' && (
          <>
            <p className="timer">{Math.floor(elapsed)}s</p>
            <p>
              Worth <strong>{points}</strong> {points === 1 ? 'point' : 'points'}
            </p>
            <progress value={elapsed} max={s.config.round_seconds} aria-label="Time elapsed" />
            {s.you_passed ? (
              <p className="big">You gave up. Waiting for the others…</p>
            ) : (
              <>
                <p>I know the…</p>
                <div className="buzz-row">
                  {CLAIMS.map(([claim, label]) => (
                    <button
                      key={claim}
                      className="buzz"
                      onClick={() => act('/api/buzz', { claim })}
                      disabled={busy || points === 0}
                    >
                      {label}
                      <small>+{claimPoints(points, claim)}</small>
                    </button>
                  ))}
                </div>
                <button className="secondary" onClick={() => act('/api/pass')} disabled={busy || points === 0}>
                  I don't know
                </button>
              </>
            )}
            {s.passed > 0 && (
              <p className="muted">
                {s.passed} of {s.players.length} gave up
              </p>
            )}
          </>
        )}

        {s.phase === 'buzzed' && (
          <>
            <p className="big">
              {s.is_buzzer ? 'You know' : `${s.buzzer} knows`} the {s.claim && CLAIM_TEXT[s.claim]}
            </p>
            <p>
              Buzzed at {s.elapsed.toFixed(1)}s for <strong>{s.buzz_points}</strong>{' '}
              {s.buzz_points === 1 ? 'point' : 'points'}.
            </p>
            {s.is_buzzer && !canJudge && <p className="big">Say your answer out loud!</p>}
            {s.track && <TrackCard track={s.track} />}
            {canJudge && (
              <div className="row">
                <button className="good" onClick={() => act('/api/judge', { correct: true })} disabled={busy}>
                  Correct
                </button>
                <button className="bad" onClick={() => act('/api/judge', { correct: false })} disabled={busy}>
                  Wrong
                </button>
              </div>
            )}
          </>
        )}

        {s.phase === 'revealed' && (
          <>
            <p className="big">
              {s.result === 'correct' && `${s.buzzer} got the ${s.claim && CLAIM_TEXT[s.claim]}! +${s.buzz_points}`}
              {s.result === 'wrong' && `${s.buzzer} was wrong. −1`}
              {s.result === 'timeout' && 'Nobody got it.'}
              {s.result === 'passed' && 'Everyone gave up.'}
            </p>
            {s.track && <TrackCard track={s.track} />}
            <button onClick={() => act('/api/next')} disabled={busy}>
              {busy ? 'Starting…' : 'Next song'}
            </button>
          </>
        )}
      </section>

      {error && <p role="alert" className="error">{error}</p>}

      <section>
        <h2>Scores</h2>
        <ol className="scores">
          {s.players.map((p) => (
            <li key={p.name} className={p.you ? 'you' : undefined}>
              <span>
                {p.name}
                {p.you && ' (you)'}
              </span>
              <span>{p.score}</span>
            </li>
          ))}
        </ol>
      </section>

      {between && s.round > 0 && (
        <button
          className="secondary"
          onClick={() => window.confirm('Reset everyone’s score to 0?') && act('/api/new-game')}
          disabled={busy}
        >
          New game
        </button>
      )}

      {between && (
        <DevicePicker current={s.device} busy={busy} onSelect={(device_id) => act('/api/device', { device_id })} />
      )}

      {between && (
        <form onSubmit={setPlaylist}>
          <label htmlFor="url">{s.playlist ? 'Change playlist' : 'Playlist link'}</label>
          <input id="url" name="url" placeholder="https://open.spotify.com/playlist/…" required />
          <button type="submit" disabled={busy}>
            Use playlist
          </button>
        </form>
      )}

      <p className="muted small">
        Points drop by 1 every {s.config.step_seconds}s. After {s.config.round_seconds}s nobody scores. A wrong answer
        costs 1 point.
      </p>
    </main>
  )
}

function TrackCard({ track }: { track: Track }) {
  return (
    <div className="track">
      {track.image && <img src={track.image} alt="" />}
      <div>
        <strong>{track.name}</strong>
        <span>{track.artists}</span>
      </div>
    </div>
  )
}

function DevicePicker({
  current,
  busy,
  onSelect,
}: {
  current: GameState['device']
  busy: boolean
  onSelect: (deviceId: string) => Promise<boolean>
}) {
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [error, setError] = useState('')

  async function load() {
    setError('')
    try {
      setDevices((await api<{ devices: Device[] }>('/api/devices')).devices)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <section>
      <h2>Speaker</h2>
      <p className="speaker">
        Playing on <strong>{current?.name ?? 'the Pi (default)'}</strong>
      </p>
      {devices === null ? (
        <button className="secondary" onClick={load}>
          Change speaker
        </button>
      ) : (
        <div className="devices">
          {devices.length === 0 && (
            <p className="muted">No devices found. Open Spotify on the device you want, then refresh.</p>
          )}
          {devices.map((d) => (
            <button
              key={d.id}
              className="secondary"
              disabled={busy || d.is_restricted || d.id === current?.id}
              onClick={async () => {
                if (await onSelect(d.id)) setDevices(null)
              }}
            >
              {d.name}
              <small>
                {d.type}
                {d.is_restricted && ' · can’t be controlled'}
                {d.id === current?.id && ' · current'}
              </small>
            </button>
          ))}
          <div className="row">
            <button className="secondary" onClick={load}>
              Refresh
            </button>
            <button className="secondary" onClick={() => setDevices(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  )
}
