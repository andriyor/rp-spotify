import type { GameState } from "../../entities/game/model";
import { Avatar, Title } from "../../shared/ui/ui";

export function Header({ state: s }: { state: GameState }) {
  const me = s.players.find((p) => p.you);
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <Title small />
        <p className="truncate text-sm text-zinc-400">
          {s.playlist ?? "No playlist yet"}
          {s.round > 0 && ` · Round ${s.round}`}
        </p>
      </div>
      {me && (
        <div className="flex shrink-0 items-center gap-2 rounded-full bg-white/5 py-1 pr-3 pl-1 ring-1 ring-white/10">
          <Avatar name={me.name} size="size-7" />
          <span className="max-w-24 truncate text-sm">{me.name}</span>
          <span className="font-bold tabular-nums">{me.score}</span>
        </div>
      )}
    </header>
  );
}
