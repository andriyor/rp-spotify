import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { api, type Device, type GameState, type Player, type Track } from './api'

type Variant = 'primary' | 'buzz' | 'ghost' | 'good' | 'bad'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300',
  buzz: 'bg-linear-to-b from-orange-400 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-950/50 hover:brightness-110',
  ghost: 'bg-white/5 text-zinc-200 ring-1 ring-white/10 hover:bg-white/10',
  good: 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300',
  bad: 'bg-rose-500 text-white hover:bg-rose-400',
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`rounded-2xl px-4 py-3 font-semibold transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/60 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${VARIANTS[variant]} ${className}`}
    />
  )
}

export function Card({ children, className = '', pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section
      className={`rounded-3xl bg-zinc-900/80 shadow-xl shadow-black/30 ring-1 ring-white/10 ${pad ? 'p-5' : ''} ${className}`}
    >
      {children}
    </section>
  )
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="w-full rounded-2xl bg-zinc-950/60 px-4 py-3 text-base text-zinc-100 ring-1 ring-white/15 placeholder:text-zinc-500 focus:ring-2 focus:ring-fuchsia-400 focus:outline-none"
    />
  )
}

const AVATAR_COLORS = [
  'bg-fuchsia-500',
  'bg-orange-500',
  'bg-sky-500',
  'bg-emerald-500',
  'bg-violet-500',
  'bg-rose-500',
  'bg-amber-500',
  'bg-teal-500',
]

export function Avatar({ name, size = 'size-8' }: { name: string; size?: string }) {
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0)
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${size} ${AVATAR_COLORS[hash % AVATAR_COLORS.length]}`}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  )
}

// Ring empties as time runs out; colour follows the points left.
export function Countdown({ elapsed, points, config }: { elapsed: number; points: number; config: GameState['config'] }) {
  const remaining = Math.max(0, 1 - elapsed / config.round_seconds)
  const r = 52
  const c = 2 * Math.PI * r
  const tone =
    points > (config.max_points * 2) / 3 ? 'text-emerald-400' : points > config.max_points / 3 ? 'text-amber-400' : 'text-rose-400'
  return (
    <div className="relative mx-auto size-44">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="9" className="stroke-white/10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - remaining)}
          className={`${tone} transition-[stroke-dashoffset] duration-200 ease-linear`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-6xl font-black tabular-nums ${tone}`}>{points}</span>
        <span className="text-xs font-semibold tracking-widest text-zinc-400 uppercase">
          {points === 1 ? 'point' : 'points'}
        </span>
        <span className="mt-1 text-sm text-zinc-300 tabular-nums">{Math.floor(elapsed)}s</span>
      </div>
    </div>
  )
}

export function TrackCard({ track, large = false }: { track: Track; large?: boolean }) {
  const art = large ? 'size-48' : 'size-16'
  return (
    <div className={large ? 'flex flex-col items-center gap-3 text-center' : 'flex items-center gap-4 text-left'}>
      {track.image ? (
        <img src={track.image} alt="" className={`${art} rounded-2xl object-cover shadow-lg shadow-black/40`} />
      ) : (
        <div
          aria-hidden="true"
          className={`${art} grid place-items-center rounded-2xl bg-linear-to-br from-fuchsia-600 to-orange-500 text-3xl`}
        >
          ♪
        </div>
      )}
      <div className="flex min-w-0 flex-col">
        <strong className={`${large ? 'text-2xl' : 'text-lg'} leading-tight font-bold`}>{track.name}</strong>
        <span className="text-zinc-400">{track.artists}</span>
      </div>
    </div>
  )
}

const MEDALS = ['bg-amber-400 text-amber-950', 'bg-zinc-300 text-zinc-900', 'bg-orange-700 text-orange-50']

export function Scoreboard({ players }: { players: Player[] }) {
  return (
    <Card>
      <h2 className="mb-3 text-sm font-semibold tracking-widest text-zinc-400 uppercase">Scores</h2>
      {players.length === 0 ? (
        <p className="text-zinc-500">Nobody has joined yet.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {players.map((p, i) => (
            <li
              key={p.name}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${p.you ? 'bg-fuchsia-500/10 ring-1 ring-fuchsia-400/40' : 'bg-white/5'}`}
            >
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${MEDALS[i] ?? 'bg-white/10 text-zinc-300'}`}
              >
                {i + 1}
              </span>
              <Avatar name={p.name} />
              <span className="min-w-0 flex-1 truncate font-medium">
                {p.name}
                {p.you && <span className="ml-2 text-xs text-fuchsia-300">you</span>}
              </span>
              <span className="text-lg font-bold tabular-nums">{p.score}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

export function DevicePicker({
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
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm text-zinc-400">Speaker</h3>
          <p className="speaker truncate font-semibold">{current?.name ?? 'The Pi (default)'}</p>
        </div>
        {devices === null && (
          <Button variant="ghost" className="shrink-0 py-2 text-sm" onClick={load}>
            Change
          </Button>
        )}
      </div>
      {devices !== null && (
        <div className="devices flex flex-col gap-2">
          {devices.length === 0 && (
            <p className="text-sm text-zinc-500">No devices found. Open Spotify on the device you want, then refresh.</p>
          )}
          {devices.map((d) => (
            <Button
              key={d.id}
              variant="ghost"
              className="flex flex-col items-start gap-0.5 text-left"
              disabled={busy || d.is_restricted || d.id === current?.id}
              onClick={async () => {
                if (await onSelect(d.id)) setDevices(null)
              }}
            >
              <span className="w-full truncate">{d.name}</span>
              <small className="text-xs font-normal text-zinc-400">
                {d.type}
                {d.is_restricted && ' · can’t be controlled'}
                {d.id === current?.id && ' · current'}
              </small>
            </Button>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" className="py-2 text-sm" onClick={load}>
              Refresh
            </Button>
            <Button variant="ghost" className="py-2 text-sm" onClick={() => setDevices(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
    </div>
  )
}
