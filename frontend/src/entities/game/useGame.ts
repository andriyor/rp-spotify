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
  const [game, setGame] = useState<{ state: GameState; receivedAt: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => performance.now());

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

  const refresh = useCallback(async () => {
    try {
      const state = await api<GameState>(
        `/api/state?player_id=${encodeURIComponent(playerId ?? "")}`,
      );
      setGame({ state, receivedAt: performance.now() });
      const me = state.players.find((p) => p.you);
      if (me) {
        localStorage.setItem(NAME_KEY, me.name);
      } else if (playerId) {
        void forget();
      }
    } catch {
      // keep the last state; the next poll retries
    }
  }, [playerId, forget]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);

  // Tick the clock between polls so the countdown moves smoothly.
  const playing = game?.state.phase === "playing";
  useEffect(() => {
    if (!playing) {
      return;
    }
    const id = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, [playing]);

  const act: Act = async (path, body = {}) => {
    setBusy(true);
    setError("");
    try {
      await api(path, { player_id: playerId, ...body });
      return true;
    } catch (error_) {
      if (error_ instanceof ApiError && error_.status === 401) {
        void forget();
      } else {
        setError((error_ as Error).message);
      }
      return false;
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  async function join(name: string) {
    setError("");
    try {
      const { player_id } = await api<{ player_id: string }>("/api/join", { name });
      localStorage.setItem(ID_KEY, player_id);
      localStorage.setItem(NAME_KEY, name.trim());
      setPlayerId(player_id);
    } catch (error_) {
      setError((error_ as Error).message);
    }
  }

  const state = game?.state ?? null;
  const elapsed =
    game && playing
      ? Math.min(
          game.state.elapsed + (now - game.receivedAt) / 1000,
          game.state.config.round_seconds,
        )
      : (state?.elapsed ?? 0);

  return {
    playerId,
    state,
    elapsed,
    error,
    busy,
    act,
    join,
    savedName: localStorage.getItem(NAME_KEY) ?? "",
  };
}
