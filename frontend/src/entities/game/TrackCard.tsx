import { Music } from "lucide-react";
import type { Track } from "./model";

export function TrackCard({ track, large = false }: { track: Track; large?: boolean }) {
  const art = large ? "size-48" : "size-16";
  return (
    <div
      className={
        large ? "flex flex-col items-center gap-3 text-center" : "flex items-center gap-4 text-left"
      }
    >
      {track.image ? (
        <img
          src={track.image}
          alt=""
          className={`${art} rounded-2xl object-cover shadow-lg shadow-black/40`}
        />
      ) : (
        <div
          aria-hidden="true"
          className={`${art} grid place-items-center rounded-2xl bg-linear-to-br from-fuchsia-600 to-orange-500`}
        >
          <Music className="size-1/2 text-white/90" />
        </div>
      )}
      <div className="flex min-w-0 flex-col">
        <strong className={`${large ? "text-2xl" : "text-lg"} leading-tight font-bold`}>
          {track.name}
        </strong>
        <span className="text-zinc-400">{track.artists}</span>
      </div>
    </div>
  );
}
