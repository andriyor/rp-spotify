import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api, type Body } from "../../shared/api/client";
import type { LyricsData, NowPlayingState } from "./model";

// Progress is counted locally, so polling only has to notice changes made elsewhere (another song, a pause,
// a seek from a phone). Own taps show at once (usePlayerControl), and a song's end triggers its own check.
const POLL_MS = 3500;

const NOW_PLAYING_KEY = ["now-playing"];

// Pauses while the tab is in the background.
export const useNowPlaying = () =>
  useQuery({
    queryKey: NOW_PLAYING_KEY,
    queryFn: () => api<NowPlayingState>("/api/now-playing"),
    refetchInterval: POLL_MS,
  });

// Spotify keeps reporting the old state for a moment after a control; ask again once it has caught up.
const SETTLE_MS = 1000;

type Playing = Extract<NowPlayingState, { hidden: false }>;

// What Spotify will report once a control has taken effect. A skip's song isn't known yet, so it shows the current
// one from the start until the next poll brings the new one (Spotify's "previous" restarts a song past 3 seconds).
function expected(cur: Playing, receivedAt: number, path: string, body: Body): Playing {
  const at = cur.progress_ms + (cur.is_playing ? Date.now() - receivedAt : 0);
  switch (path) {
    case "/api/player/play-pause":
      return { ...cur, is_playing: !cur.is_playing, progress_ms: at };
    case "/api/player/next":
    case "/api/player/previous":
      return { ...cur, is_playing: true, progress_ms: 0 };
    case "/api/seek":
      return { ...cur, progress_ms: Number(body.position_ms) };
    default:
      return cur;
  }
}

// Play/pause, skip, seek and transfer: each shows its effect at once and is undone if Spotify refuses it.
export function usePlayerControl() {
  const queryClient = useQueryClient();
  // One refresh after a burst of taps, not one per tap.
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  const mutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body: Body }) => api(path, body),
    onMutate: async ({ path, body }) => {
      // A poll already on its way would bring back the old state, so drop it.
      await queryClient.cancelQueries({ queryKey: NOW_PLAYING_KEY });
      const before = queryClient.getQueryState<NowPlayingState>(NOW_PLAYING_KEY);
      queryClient.setQueryData<NowPlayingState>(NOW_PLAYING_KEY, (cur) =>
        cur && !cur.hidden ? expected(cur, before?.dataUpdatedAt ?? Date.now(), path, body) : cur,
      );
      return { before };
    },
    onError: (_error, _vars, result) => {
      // Put back the last answer and its time, so the position counts on from there.
      if (result?.before?.data) {
        queryClient.setQueryData(NOW_PLAYING_KEY, result.before.data, {
          updatedAt: result.before.dataUpdatedAt,
        });
      }
    },
    onSuccess: () => {
      clearTimeout(settle.current);
      settle.current = setTimeout(
        () => void queryClient.invalidateQueries({ queryKey: NOW_PLAYING_KEY }),
        SETTLE_MS,
      );
    },
  });
  const control = (path: string, body: Body = {}) =>
    mutation.mutateAsync({ path, body }).then(
      () => true,
      () => false,
    );
  return { control, mutation };
}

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
