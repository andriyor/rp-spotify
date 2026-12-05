import type { GameState } from "../../entities/game/model";

// Ring empties as time runs out; colour follows the points left.
export function Countdown({
  elapsed,
  points,
  config,
}: {
  elapsed: number;
  points: number;
  config: GameState["config"];
}) {
  const remaining = Math.max(0, 1 - elapsed / config.round_seconds);
  const r = 52;
  const c = 2 * Math.PI * r;
  const tone =
    points > (config.max_points * 2) / 3
      ? "text-emerald-400"
      : points > config.max_points / 3
        ? "text-amber-400"
        : "text-rose-400";
  return (
    <div className="relative mx-auto size-44">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="9" className="stroke-white/10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - remaining)}
          className={`${tone} transition-[stroke-dashoffset] duration-200 ease-linear`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-6xl font-black tabular-nums ${tone}`}>{points}</span>
        <span className="text-xs font-semibold tracking-widest text-zinc-400 uppercase">
          {points === 1 ? "point" : "points"}
        </span>
        <span className="mt-1 text-sm text-zinc-300 tabular-nums">{Math.floor(elapsed)}s</span>
      </div>
    </div>
  );
}
