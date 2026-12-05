import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Body } from "../../shared/api/client";
import type { GameState } from "./model";

const ID_KEY = "playerId";
const NAME_KEY = "playerName";
const POLL_MS = 1000;

export type Act = (path: string, body?: Body) => Promise<boolean>;

// Shared game state polled from the server, plus this device's player identity and actions.
export function useGame() {
  const [playerId, setPlayerId] = useState(() => localStorage.getItem(ID_KEY));
  const queryClient = useQueryClient();
  const [joinError, setJoinError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  // The server lost this player (e.g. it restarted): rejoin with the saved name, else show the join form.
  const forget = useCallback(async () => {
    localStorage.removeItem(ID_KEY);
    const name = localStorage.getItem(NAME_KEY);
    if (name) {
      try {
        const { player_id } = await api<{ player_id: string }>("/api/join", { name });
        localStorage.setItem(ID_KEY, player_id);
        setPlayerId(player_id);
        return;
      } catch {
        // fall back to the join form, prefilled with the saved name
      }
    }
    setPlayerId(null);
  }, []);

  const game = useQuery({
    queryKey: ["game", playerId],
    queryFn: async () => {
      const state = await api<GameState>(
        `/api/state?player_id=${encodeURIComponent(playerId ?? "")}`,
      );
      const me = state.players.find((p) => p.you);
      if (me) {
        localStorage.setItem(NAME_KEY, me.name);
      } else if (playerId) {
        void forget();
      }
      return state;
    },
    refetchInterval: POLL_MS,
    // Keep showing the game while a new player id loads its first state.
    placeholderData: keepPreviousData,
  });

  // Tick the clock between polls so the countdown moves smoothly.
  const playing = game.data?.phase === "playing";
  useEffect(() => {
    if (!playing) {
      return;
    }
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [playing]);

  const action = useMutation({
    mutationFn: ({ path, body }: { path: string; body: Body }) =>
      api(path, { player_id: playerId, ...body }),
    onError: (error_) => {
      if (error_ instanceof ApiError && error_.status === 401) {
        void forget();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["game"] }),
  });
  const act: Act = (path, body = {}) =>
    action.mutateAsync({ path, body }).then(
      () => true,
      () => false,
    );
  // A lost player rejoins instead of seeing the error.
  const actionError =
    action.error && !(action.error instanceof ApiError && action.error.status === 401)
      ? action.error.message
      : "";

  async function join(name: string) {
    setJoinError("");
    try {
      const { player_id } = await api<{ player_id: string }>("/api/join", { name });
      localStorage.setItem(ID_KEY, player_id);
      localStorage.setItem(NAME_KEY, name.trim());
      setPlayerId(player_id);
    } catch (error_) {
      setJoinError((error_ as Error).message);
    }
  }

  const state = game.data ?? null;
  const elapsed =
    state && playing
      ? Math.min(
          state.elapsed + (game.isPlaceholderData ? 0 : now - game.dataUpdatedAt) / 1000,
          state.config.round_seconds,
        )
      : (state?.elapsed ?? 0);

  return {
    playerId,
    state,
    elapsed,
    error: joinError || actionError,
    busy: action.isPending,
    act,
    join,
    savedName: localStorage.getItem(NAME_KEY) ?? "",
  };
}
