// What the Now playing tab knows about the song playing: Spotify's state and the looked-up lyrics and facts.
export type NowPlayingTrack = {
  id: string;
  name: string;
  artists: Array<string>;
  album: string;
  year: string | null;
  image: string | null;
  duration_ms: number;
};

export type NowPlayingState =
  | { hidden: true }
  | {
      hidden: false;
      is_playing: boolean;
      progress_ms: number;
      device: { id: string; name: string } | null;
      track: NowPlayingTrack | null;
    };

// words: each word's start time, when LRCLIB has the song word by word.
export type LyricLine = {
  t_ms: number | null;
  text: string;
  words?: Array<{ t_ms: number; text: string }>;
};
export type Annotation = {
  id: number;
  start: number;
  end: number;
  text: string;
  url: string | null;
};
export type OtherNote = { id: number; fragment: string; text: string; url: string | null };

export type LyricsData = {
  lines: Array<LyricLine>;
  synced: boolean;
  annotations: Array<Annotation>;
  other_notes: Array<OtherNote>;
  description: string | null;
  genius_url: string | null;
  lrclib_url: string | null;
  youtube_id: string | null;
  credits: Array<{ label: string; names: Array<string> }>;
  released: { date: string | null; year: string } | null;
  relations: Array<{ type: string; songs: Array<{ title: string; url: string | null }> }>;
};
