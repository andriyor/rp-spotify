// Facts about an artist from MusicBrainz, and their bio from Genius.
export type ArtistInfo = {
  name: string;
  genres?: Array<string>;
  type?: string | null;
  area?: string | null;
  begin_area?: string | null;
  begin?: string | null;
  end?: string | null;
  ended?: boolean;
  members?: Array<{ name: string; begin: string | null; end: string | null; ended: boolean }>;
  bio?: string;
  genius_artist_url?: string | null;
  musicbrainz_url?: string;
};
