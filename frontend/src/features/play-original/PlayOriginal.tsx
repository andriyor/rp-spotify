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
      className="mt-1.5 flex max-w-full items-center gap-1 text-xs text-emerald-300 transition hover:text-emerald-200 disabled:opacity-50"
    >
      <span aria-hidden="true">▶</span>
      <span className="truncate">
        Original: {original.album} · {original.year}
      </span>
    </button>
  );
}
