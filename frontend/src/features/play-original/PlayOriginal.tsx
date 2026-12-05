import { useOriginal } from "../../entities/song/queries";
import type { Body } from "../../shared/api/client";

// Shown only when something other than the original is playing; plays the original within its album.
export function PlayOriginal({
  trackId,
  busy,
  onAct,
}: {
  trackId: string;
  busy: boolean;
  onAct: (path: string, body?: Body) => Promise<boolean>;
}) {
  const { data: original } = useOriginal(trackId);
  if (!original) {
    return null;
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() =>
        void onAct("/api/play-in-album", { track_uri: original.uri, album_uri: original.album_uri })
      }
      title={`Play “${original.name}” from ${original.album} (${original.year})`}
      className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-emerald-400/10 py-0.5 pr-2.5 pl-0.5 text-xs ring-1 ring-emerald-400/30 transition hover:bg-emerald-400/20 disabled:opacity-50"
    >
      <span className="grid size-4 shrink-0 place-items-center rounded-full bg-emerald-400 text-emerald-950">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="ml-px size-2.5">
          <path d="M8 5v14l11-7z" />
        </svg>
      </span>
      <span className="shrink-0 font-semibold text-emerald-200">Original</span>
      <span className="truncate text-zinc-300">
        {original.album} · {original.year}
      </span>
    </button>
  );
}
