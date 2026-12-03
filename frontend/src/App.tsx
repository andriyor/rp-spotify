import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { api, ApiError, CLAIM_TEXT, claimPoints, pointsAt, type Claim, type GameState } from './api'
import { Avatar, Button, Card, Countdown, DevicePicker, Scoreboard, TrackCard, Input } from './ui'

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

  if (!game)
    return (
      <main className="grid min-h-dvh place-items-center text-zinc-400" aria-busy="true">
        Loading…
      </main>
    )
  const s = game.state

  if (!playerId)
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-5 py-10">
        <div className="text-center">
          <div aria-hidden="true" className="mb-4 text-6xl">
            🎧
          </div>
          <Title />
          <p className="mt-2 text-zinc-400">Guess the song before everyone else. Join from your phone to play.</p>
        </div>
        <Card>
          <form onSubmit={join} className="flex flex-col gap-3">
            <label htmlFor="name" className="text-sm font-medium text-zinc-300">
              Your name
            </label>
            <Input
              id="name"
              name="name"
              maxLength={20}
              required
              autoFocus
              autoComplete="nickname"
              defaultValue={localStorage.getItem(NAME_KEY) ?? ''}
            />
            <Button type="submit" className="text-lg">
              Join the game
            </Button>
          </form>
          {error && <ErrorBox message={error} />}
        </Card>
      </main>
    )

  const elapsed = playing ? Math.min(s.elapsed + (now - game.receivedAt) / 1000, s.config.round_seconds) : s.elapsed
  const points = pointsAt(elapsed, s.config)
  const canJudge = !s.is_buzzer || s.players.length === 1
  const between = s.phase === 'idle' || s.phase === 'revealed'
  const me = s.players.find((p) => p.you)
  const claimText = s.claim ? CLAIM_TEXT[s.claim] : ''

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-6">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Title small />
          <p className="truncate text-sm text-zinc-400">
            {s.playlist ?? 'No playlist yet'}
            {s.round > 0 && ` · Round ${s.round}`}
          </p>
        </div>
        {me && (
          <div className="flex shrink-0 items-center gap-2 rounded-full bg-white/5 py-1 pr-3 pl-1 ring-1 ring-white/10">
            <Avatar name={me.name} size="size-7" />
            <span className="max-w-24 truncate text-sm">{me.name}</span>
            <span className="font-bold tabular-nums">{me.score}</span>
          </div>
        )}
      </header>

      {!s.spotify_ready && (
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

      <Card className="stage flex flex-col gap-5 text-center">
        {s.phase === 'idle' && (
          <>
            <div aria-hidden="true" className="text-5xl">
              🎵
            </div>
            <p className="text-lg text-zinc-300">
              {s.playlist ? 'Ready when you are.' : 'Add a playlist in the settings below to start.'}
            </p>
            {s.playlist && (
              <Button onClick={() => act('/api/next')} disabled={busy} className="py-4 text-lg">
                {busy ? 'Starting…' : 'Play a song'}
              </Button>
            )}
          </>
        )}

        {s.phase === 'playing' && (
          <>
            <Countdown elapsed={elapsed} points={points} config={s.config} />
            <p className="sr-only">
              {points} points left, {Math.floor(elapsed)} seconds played.
            </p>
            {s.you_passed ? (
              <p className="rounded-2xl bg-white/5 px-4 py-3 text-zinc-300">You gave up. Waiting for the others…</p>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-sm font-semibold tracking-widest text-zinc-400 uppercase">I know the…</p>
                <div className="buzz-row grid grid-cols-3 gap-2">
                  {CLAIMS.map(([claim, label]) => (
                    <Button
                      key={claim}
                      variant="buzz"
                      className="flex flex-col items-center gap-0.5 py-5 text-lg"
                      onClick={() => act('/api/buzz', { claim })}
                      disabled={busy || points === 0}
                    >
                      {label}
                      <span className="text-xs font-medium opacity-90">+{claimPoints(points, claim)}</span>
                    </Button>
                  ))}
                </div>
                <Button variant="ghost" onClick={() => act('/api/pass')} disabled={busy || points === 0}>
                  I don’t know
                </Button>
              </div>
            )}
            {s.passed > 0 && (
              <p className="text-sm text-zinc-400" aria-live="polite">
                {s.passed} of {s.players.length} gave up
              </p>
            )}
          </>
        )}

        {s.phase === 'buzzed' && (
          <>
            <div className="flex flex-col items-center gap-2" aria-live="polite">
              <Avatar name={s.buzzer ?? '?'} size="size-14 text-2xl" />
              <p className="text-2xl font-bold">
                {s.is_buzzer ? 'You know' : `${s.buzzer} knows`} the {claimText}
              </p>
              <p className="text-sm text-zinc-400">
                Buzzed at {s.elapsed.toFixed(1)}s for {s.buzz_points} {s.buzz_points === 1 ? 'point' : 'points'}
              </p>
            </div>
            {s.is_buzzer && !canJudge && (
              <p className="animate-pulse rounded-2xl bg-fuchsia-500/15 px-4 py-4 text-xl font-semibold text-fuchsia-200">
                Say your answer out loud!
              </p>
            )}
            {s.track && <TrackCard track={s.track} />}
            {canJudge && (
              <div className="grid grid-cols-2 gap-3">
                <Button variant="good" className="py-4 text-lg" onClick={() => act('/api/judge', { correct: true })} disabled={busy}>
                  Correct
                </Button>
                <Button variant="bad" className="py-4 text-lg" onClick={() => act('/api/judge', { correct: false })} disabled={busy}>
                  Wrong
                </Button>
              </div>
            )}
          </>
        )}

        {s.phase === 'revealed' && (
          <>
            <ResultBanner state={s} claimText={claimText} />
            {s.track && <TrackCard track={s.track} large />}
            <Button onClick={() => act('/api/next')} disabled={busy} className="py-4 text-lg">
              {busy ? 'Starting…' : 'Next song'}
            </Button>
          </>
        )}
      </Card>

      {error && <ErrorBox message={error} />}

      <Scoreboard players={s.players} />

      {between && (
        <Card pad={false}>
          <details open={!s.playlist} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-3xl p-5 text-sm font-semibold tracking-widest text-zinc-400 uppercase focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/60">
              Game settings
              <span aria-hidden="true" className="transition group-open:rotate-180">
                ▾
              </span>
            </summary>
            <div className="flex flex-col gap-5 px-5 pb-5">
              <DevicePicker current={s.device} busy={busy} onSelect={(device_id) => act('/api/device', { device_id })} />
              <form onSubmit={setPlaylist} className="flex flex-col gap-2">
                <label htmlFor="url" className="text-sm text-zinc-400">
                  {s.playlist ? 'Change playlist' : 'Playlist link'}
                </label>
                <Input id="url" name="url" placeholder="https://open.spotify.com/playlist/…" required />
                <Button type="submit" variant="ghost" disabled={busy}>
                  Use playlist
                </Button>
              </form>
              {s.round > 0 && (
                <Button
                  variant="ghost"
                  className="text-rose-300"
                  onClick={() => window.confirm('Reset everyone’s score to 0?') && act('/api/new-game')}
                  disabled={busy}
                >
                  New game
                </Button>
              )}
            </div>
          </details>
        </Card>
      )}

      <p className="px-2 text-center text-xs leading-relaxed text-zinc-500">
        Points drop by 1 every {s.config.step_seconds}s and reach 0 after {s.config.round_seconds}s. Title or artist alone
        is worth half. A wrong answer costs 1 point.
      </p>
    </main>
  )
}

function Title({ small = false }: { small?: boolean }) {
  return (
    <h1
      className={`bg-linear-to-r from-fuchsia-400 via-pink-300 to-orange-300 bg-clip-text font-black tracking-tight text-transparent ${small ? 'text-2xl' : 'text-4xl'}`}
    >
      Music guesser
    </h1>
  )
}

function ErrorBox({ message }: { message: ReactNode }) {
  return (
    <p role="alert" className="mt-3 rounded-2xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300 ring-1 ring-rose-500/30">
      {message}
    </p>
  )
}

function ResultBanner({ state: s, claimText }: { state: GameState; claimText: string }) {
  const [text, tone] =
    s.result === 'correct'
      ? [`${s.buzzer} got the ${claimText}! +${s.buzz_points}`, 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30']
      : s.result === 'wrong'
        ? [`${s.buzzer} was wrong. −1`, 'bg-rose-500/15 text-rose-300 ring-rose-500/30']
        : s.result === 'passed'
          ? ['Everyone gave up.', 'bg-white/5 text-zinc-300 ring-white/10']
          : ['Nobody got it.', 'bg-white/5 text-zinc-300 ring-white/10']
  return (
    <p aria-live="polite" className={`rounded-2xl px-4 py-3 text-xl font-bold ring-1 ${tone}`}>
      {text}
    </p>
  )
}
