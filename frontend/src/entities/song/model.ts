// What the Now playing tab knows about the song playing: Spotify's state and the looked-up lyrics and facts.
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
