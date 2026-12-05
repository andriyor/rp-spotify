import { useGame } from "../../entities/game/useGame";
import { useMe } from "../../entities/host/queries";
import { JoinScreen } from "../../features/join-game/JoinScreen";
import { ShareRoom } from "../../features/share-room/ShareRoom";
import { Card, ErrorBox } from "../../shared/ui/ui";
import { Settings } from "../../widgets/game-settings/Settings";
import { Header } from "../../widgets/header/Header";
import { Round } from "../../widgets/round/Round";
import { Scoreboard } from "../../widgets/scoreboard/Scoreboard";

export function GamePage({ code }: { code: string }) {
  const { playerId, ended, state: s, elapsed, error, busy, act, join, savedName } = useGame(code);
  // A logged-in host joins under their Spotify name; players get the name they typed last time.
  const spotifyName = useMe().data?.name.slice(0, 20);

  if (ended) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
        <Card className="text-center text-zinc-300">
          This room has ended. Ask the host for the new link.
        </Card>
      </main>
    );
  }

  if (!s) {
    return (
      <main className="grid min-h-dvh place-items-center text-zinc-400" aria-busy="true">
        Loading…
      </main>
    );
  }

  if (!playerId) {
    return (
      <JoinScreen
        key={spotifyName}
        savedName={spotifyName ?? savedName}
        error={error}
        onJoin={join}
      />
    );
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-6">
      <Header state={s} />

      {s.is_host && <ShareRoom code={code} />}

      <Round state={s} elapsed={elapsed} busy={busy} act={act} />

      {error && <ErrorBox message={error} />}

      <Scoreboard players={s.players} />

      {s.is_host && (s.phase === "idle" || s.phase === "revealed") && (
        <Settings state={s} busy={busy} act={act} />
      )}

      <p className="px-2 text-center text-xs leading-relaxed text-zinc-500">
        Points drop by 1 every {s.config.step_seconds}s and reach 0 after {s.config.round_seconds}s.
        Title or artist alone is worth half. A wrong answer costs 1 point.
      </p>
    </main>
  );
}
