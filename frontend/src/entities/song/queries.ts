import { useQuery } from "@tanstack/react-query";
import { api } from "../../shared/api/client";
import type { LyricsData, NowPlayingState } from "./model";

// Progress is counted locally, so polling only has to notice changes made elsewhere (another song, a pause,
// a seek from a phone). Own taps refresh straight away, and a song's end triggers its own check.
const POLL_MS = 3500;

export const NOW_PLAYING_KEY = ["now-playing"];

// Pauses while the tab is in the background.
export const useNowPlaying = () =>
  useQuery({
    queryKey: NOW_PLAYING_KEY,
    queryFn: () => api<NowPlayingState>("/api/now-playing"),
    refetchInterval: POLL_MS,
  });

// A song's lyrics and facts don't change, so each is fetched once and kept for going back to it.
export const useLyrics = (trackId: string | null) =>
  useQuery({
    queryKey: ["lyrics", trackId],
    queryFn: () => api<LyricsData>(`/api/lyrics?track_id=${trackId}`),
    enabled: trackId !== null,
    staleTime: Infinity,
  });

export type OriginalVersion = {
  name: string;
  album: string;
  year: string;
  uri: string;
  album_uri: string;
} | null;

// The song's first studio release, when a compilation or later edition is playing.
export const useOriginal = (trackId: string | null) =>
  useQuery({
    queryKey: ["original", trackId],
    queryFn: () =>
      api<{ original: OriginalVersion }>(`/api/original?track_id=${trackId}`).then(
        (d) => d.original,
      ),
    enabled: trackId !== null,
    staleTime: Infinity,
  });
