import { useGame } from "../../entities/game/useGame";
import { JoinScreen } from "../../features/join-game/JoinScreen";
import { ErrorBox } from "../../shared/ui/ui";
import { Settings } from "../../widgets/game-settings/Settings";
import { Header } from "../../widgets/header/Header";
import { Round } from "../../widgets/round/Round";
import { Scoreboard } from "../../widgets/scoreboard/Scoreboard";

export function GamePage() {
  const { playerId, state: s, elapsed, error, busy, act, join, savedName } = useGame();

  if (!s) {
    return (
      <main className="grid min-h-dvh place-items-center text-zinc-400" aria-busy="true">
        Loading…
      </main>
    );
  }

  if (!playerId) {
    return <JoinScreen savedName={savedName} error={error} onJoin={join} />;
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-6">
      <Header state={s} />

      {!s.spotify_ready && (
        <ErrorBox
          message={
            <>
              The server isn’t logged in to Spotify.{" "}
              <a href="/api/login" className="underline">
                Log in
              </a>{" "}
              (only works from 127.0.0.1).
            </>
          }
        />
      )}

      <Round state={s} elapsed={elapsed} busy={busy} act={act} />

      {error && <ErrorBox message={error} />}

      <Scoreboard players={s.players} />

      {(s.phase === "idle" || s.phase === "revealed") && (
        <Settings state={s} busy={busy} act={act} />
      )}

      <p className="px-2 text-center text-xs leading-relaxed text-zinc-500">
        Points drop by 1 every {s.config.step_seconds}s and reach 0 after {s.config.round_seconds}s.
        Title or artist alone is worth half. A wrong answer costs 1 point.
      </p>
    </main>
  );
}
