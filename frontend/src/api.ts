export type Track = { name: string; artists: string; image: string | null; uri: string }
export type Player = { name: string; score: number; you: boolean }
export type Claim = 'title' | 'artist' | 'both'
export type Device = { id: string; name: string; type: string; is_restricted: boolean }

export type GameState = {
  phase: 'idle' | 'playing' | 'buzzed' | 'revealed'
  playlist: string | null
  round: number
  elapsed: number
  buzzer: string | null
  is_buzzer: boolean
  passed: number
  you_passed: boolean
  buzz_points: number
  claim: Claim | null
  device: { id: string; name: string } | null
  result: 'correct' | 'wrong' | 'timeout' | 'passed' | null
  track: Track | null
  joined: boolean
  players: Player[]
  config: { step_seconds: number; max_points: number; round_seconds: number }
  spotify_ready: boolean
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(
    path,
    body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, typeof data.detail === 'string' ? data.detail : 'Request failed')
  return data as T
}

// Mirrors claim_points in backend/game.py: title or artist alone is worth half, rounded up.
export function claimPoints(points: number, claim: Claim): number {
  return claim === 'both' ? points : Math.ceil(points / 2)
}

export const CLAIM_TEXT: Record<Claim, string> = { title: 'title', artist: 'artist', both: 'title and artist' }

export function pointsAt(elapsed: number, { step_seconds, max_points }: GameState['config']): number {
  return Math.max(0, max_points - Math.floor(elapsed / step_seconds))
}
