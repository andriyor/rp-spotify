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

export type NowPlayingTrack = {
  id: string
  name: string
  artists: string[]
  album: string
  year: string | null
  image: string | null
  duration_ms: number
}

export type NowPlayingState =
  | { hidden: true }
  | {
      hidden: false
      is_playing: boolean
      progress_ms: number
      device: { id: string; name: string } | null
      track: NowPlayingTrack | null
    }

export type LyricLine = { t_ms: number | null; text: string }
export type Annotation = { id: number; start: number; end: number; text: string; url: string | null }
export type OtherNote = { id: number; fragment: string; text: string; url: string | null }

export type LyricsData = {
  lines: LyricLine[]
  synced: boolean
  annotations: Annotation[]
  other_notes: OtherNote[]
  description: string | null
  genius_url: string | null
  lrclib_url: string | null
  youtube_id: string | null
  credits: { label: string; names: string[] }[]
  released: { date: string | null; year: string } | null
  relations: { type: string; songs: { title: string; url: string | null }[] }[]
}

export type ArtistInfo = {
  name: string
  genres?: string[]
  type?: string | null
  area?: string | null
  begin_area?: string | null
  begin?: string | null
  end?: string | null
  ended?: boolean
  members?: { name: string; begin: string | null; end: string | null; ended: boolean }[]
  bio?: string
  genius_artist_url?: string | null
  musicbrainz_url?: string
}
