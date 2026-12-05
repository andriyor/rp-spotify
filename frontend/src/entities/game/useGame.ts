import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Body } from "../../shared/api/client";
import type { GameState } from "./model";

const NAME_KEY = "playerName";
const POLL_MS = 1000;

// A room action such as "next" or "buzz"; the player id is added.
export type Act = (action: string, body?: Body) => Promise<boolean>;

// One room's game state polled from the server, plus this device's player in it and its actions.
export function useGame(code: string) {
  const room = `/api/rooms/${encodeURIComponent(code)}`;
  // Each room has its own player id; the name is reused to join the next room quickly.
  const ID_KEY = `playerId:${code}`;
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
        const { player_id } = await api<{ player_id: string }>(`${room}/join`, { name });
        localStorage.setItem(ID_KEY, player_id);
        setPlayerId(player_id);
        return;
      } catch {
        // fall back to the join form, prefilled with the saved name
      }
    }
    setPlayerId(null);
  }, [room, ID_KEY]);

  const game = useQuery({
    queryKey: ["game", code, playerId],
    queryFn: async () => {
      const state = await api<GameState>(
        `${room}/state?player_id=${encodeURIComponent(playerId ?? "")}`,
      );
      const me = state.players.find((p) => p.you);
      if (me) {
        localStorage.setItem(NAME_KEY, me.name);
      } else if (playerId) {
        void forget();
      }
      return state;
    },
    // A dead link stays dead: stop asking.
    refetchInterval: (q) =>
      q.state.error instanceof ApiError && q.state.error.status === 404 ? false : POLL_MS,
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
    mutationFn: ({ name, body }: { name: string; body: Body }) =>
      api(`${room}/${name}`, { player_id: playerId, ...body }),
    onError: (error_) => {
      if (error_ instanceof ApiError && error_.status === 401) {
        void forget();
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["game"] }),
  });
  const act: Act = (name, body = {}) =>
    action.mutateAsync({ name, body }).then(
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
      const { player_id } = await api<{ player_id: string }>(`${room}/join`, { name });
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

  // The host made a new room (or the server restarted): this link is dead.
  const ended = game.error instanceof ApiError && game.error.status === 404;

  return {
    playerId,
    ended,
    state,
    elapsed,
    error: joinError || actionError,
    busy: action.isPending,
    act,
    join,
    savedName: localStorage.getItem(NAME_KEY) ?? "",
  };
}
