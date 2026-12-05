import { Header } from './components/Header'
import { JoinScreen } from './components/JoinScreen'
import { NowPlaying } from './components/NowPlaying'
import { Round } from './components/Round'
import { Scoreboard } from './components/Scoreboard'
import { Settings } from './components/Settings'
import { ErrorBox } from './components/ui'
import { useGame } from './useGame'
import { useEffect, useState } from 'react'

type Tab = 'game' | 'now'
const tabFromHash = (): Tab => (location.hash === '#now' ? 'now' : 'game')

function Tabs({ tab }: { tab: Tab }) {
  const item = (t: Tab, href: string, label: string) => (
    <a
      href={href}
      aria-current={tab === t ? 'page' : undefined}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === t ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
    >
      {label}
    </a>
  )
  return (
    <nav className="flex justify-center pt-4">
      <div className="flex gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
        {item('game', '#', 'Game')}
        {item('now', '#now', 'Now playing')}
      </div>
    </nav>
  )
}

export default function App() {
  const [tab, setTab] = useState(tabFromHash)
  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <>
      <Tabs tab={tab} />
      {tab === 'now' ? <NowPlaying /> : <Game />}
    </>
  )
}

function Game() {
  const { playerId, state: s, elapsed, error, busy, act, join, savedName } = useGame()

  if (!s)
    return (
      <main className="grid min-h-dvh place-items-center text-zinc-400" aria-busy="true">
        Loading…
      </main>
    )

  if (!playerId) return <JoinScreen savedName={savedName} error={error} onJoin={join} />

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-6">
      <Header state={s} />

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

      <Round state={s} elapsed={elapsed} busy={busy} act={act} />

      {error && <ErrorBox message={error} />}

      <Scoreboard players={s.players} />

      {(s.phase === 'idle' || s.phase === 'revealed') && <Settings state={s} busy={busy} act={act} />}

      <p className="px-2 text-center text-xs leading-relaxed text-zinc-500">
        Points drop by 1 every {s.config.step_seconds}s and reach 0 after {s.config.round_seconds}s. Title or artist alone
        is worth half. A wrong answer costs 1 point.
      </p>
    </main>
  )
}
