import type { Player } from "../../entities/game/model";
import { Avatar, Card } from "../../shared/ui/ui";

const MEDALS = [
  "bg-amber-400 text-amber-950",
  "bg-zinc-300 text-zinc-900",
  "bg-orange-700 text-orange-50",
];

export function Scoreboard({ players }: { players: Array<Player> }) {
  return (
    <Card>
      <h2 className="mb-3 text-sm font-semibold tracking-widest text-zinc-400 uppercase">Scores</h2>
      {players.length === 0 ? (
        <p className="text-zinc-500">Nobody has joined yet.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {players.map((p, i) => (
            <li
              key={p.name}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${p.you ? "bg-fuchsia-500/10 ring-1 ring-fuchsia-400/40" : "bg-white/5"}`}
            >
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${MEDALS[i] ?? "bg-white/10 text-zinc-300"}`}
              >
                {i + 1}
              </span>
              <Avatar name={p.name} />
              <span className="min-w-0 flex-1 truncate font-medium">
                {p.name}
                {p.you && <span className="ml-2 text-xs text-fuchsia-300">you</span>}
              </span>
              <span className="text-lg font-bold tabular-nums">{p.score}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
