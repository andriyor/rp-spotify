import { useState } from "react";
import type { NowPlayingState } from "../../entities/song/model";
import type { Body } from "../../shared/api/client";
import { GenrePanel, GenrePills } from "../../features/explain-genre/GenreInfo";
import { useGenreInfo } from "../../features/explain-genre/useGenreInfo";
import { PlayOriginal } from "../../features/play-original/PlayOriginal";
import { DevicePicker } from "../../features/pick-device/DevicePicker";
import { Button, Card } from "../../shared/ui/ui";

// Drawn icons: the ⏮ ⏭ characters are missing from many fonts.
const ICONS = {
  previous: "M5 5h2v14H5zM19 5v14L8 12z",
  next: "M17 5h2v14h-2zM5 5v14l11-7z",
  play: "M7 4v16l13-8z",
  pause: "M6 5h4v14H6zm8 0h4v14h-4z",
  artist:
    "M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5z",
  album:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 13.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7zm0-5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  year: "M7 2h2v2h6V2h2v2h3v18H4V4h3zm-1 8v10h12V10z",
};

function Icon({ name, className = "size-5" }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 fill-current ${className}`}>
      <path d={ICONS[name]} />
    </svg>
  );
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type Props = {
  np: NowPlayingState;
  positionMs: number;
  genres: Array<string>;
  // The first release when Genius knows an earlier one than the edition playing.
  released: { date: string | null; year: string } | null;
  busy: boolean;
  onAct: (path: string, body?: Body) => Promise<boolean>;
  onSeek: (ms: number) => void;
};

// The song playing, its controls and the speaker; stays at the top while the lyrics scroll under it.
export function PlayerBar({
  np,
  positionMs: position,
  genres,
  released,
  busy,
  onAct,
  onSeek,
}: Props) {
  const shown = np.hidden ? null : np;
  const track = shown?.track ?? null;
  const firstYear = released?.year ?? null;
  const genre = useGenreInfo();
  // Where the progress slider is while it's being dragged; sent to Spotify on release.
  const [dragMs, setDragMs] = useState<number | null>(null);
  function commitDrag() {
    if (dragMs === null) {
      return;
    }
    onSeek(dragMs);
    setDragMs(null);
  }

  return (
    <Card className="sticky top-2 z-10 flex flex-col gap-3 bg-zinc-900! p-3" pad={false}>
      <div className="flex items-center gap-3">
        {track?.image ? (
          <img src={track.image} alt="" className="size-16 shrink-0 rounded-xl object-cover" />
        ) : (
          <div className="size-16 shrink-0 rounded-xl bg-white/5" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">
            {np.hidden ? "A round is in progress" : (track?.name ?? "Nothing playing")}
          </p>
          {track && !np.hidden ? (
            // Icons tell artist, album and year apart; the hidden labels say it for screen readers.
            <dl className="flex min-w-0 items-center gap-3 text-sm">
              <div title="Artists" className="flex min-w-0 items-center gap-1 text-zinc-200">
                <dt className="sr-only">Artists</dt>
                <Icon name="artist" className="size-3.5 text-zinc-500" />
                <dd className="truncate">{track.artists.join(", ")}</dd>
              </div>
              <div title="Album" className="flex min-w-0 items-center gap-1 text-zinc-400">
                <dt className="sr-only">Album</dt>
                <Icon name="album" className="size-3.5 text-zinc-500" />
                <dd className="truncate">{track.album}</dd>
              </div>
              {(firstYear ?? track.year) && (
                <div
                  title={
                    firstYear && firstYear !== track.year
                      ? `First released ${released?.date ?? firstYear}; this edition ${track.year}`
                      : "Released"
                  }
                  className="flex shrink-0 items-center gap-1 text-zinc-400 tabular-nums"
                >
                  <dt className="sr-only">Released</dt>
                  <Icon name="year" className="size-3.5 text-zinc-500" />
                  <dd>
                    {firstYear ?? track.year}
                    {firstYear && track.year && firstYear !== track.year && (
                      <span className="text-zinc-500"> · edition {track.year}</span>
                    )}
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="truncate text-sm text-zinc-400">
              {np.hidden
                ? "The song shows up again once the answer is revealed"
                : "Start Spotify on any device"}
            </p>
          )}
          {!np.hidden && <GenrePills genres={genres} {...genre} />}
          {track && !np.hidden && <PlayOriginal trackId={track.id} busy={busy} onAct={onAct} />}
        </div>
        {shown && (
          <div className="flex shrink-0 gap-1">
            <Button
              variant="ghost"
              className="grid size-10 place-items-center p-0!"
              disabled={busy}
              onClick={() => onAct("/api/player/previous")}
              aria-label="Previous"
            >
              <Icon name="previous" />
            </Button>
            <Button
              className="grid size-10 place-items-center p-0!"
              disabled={busy}
              onClick={() => onAct("/api/player/play-pause")}
              aria-label={shown.is_playing ? "Pause" : "Play"}
            >
              <Icon name={shown.is_playing ? "pause" : "play"} />
            </Button>
            <Button
              variant="ghost"
              className="grid size-10 place-items-center p-0!"
              disabled={busy}
              onClick={() => onAct("/api/player/next")}
              aria-label="Next"
            >
              <Icon name="next" />
            </Button>
          </div>
        )}
      </div>

      <GenrePanel genres={genres} {...genre} />

      {track && (
        <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
          <span>{clock(dragMs ?? position)}</span>
          <input
            type="range"
            min={0}
            max={track.duration_ms}
            step={1000}
            value={dragMs ?? position}
            disabled={busy}
            aria-label="Position in the song"
            aria-valuetext={clock(dragMs ?? position)}
            onChange={(e) => setDragMs(Number(e.target.value))}
            onPointerUp={commitDrag}
            onKeyUp={commitDrag}
            onBlur={commitDrag}
            className="h-1 flex-1 cursor-pointer accent-emerald-400"
          />
          <span>{clock(track.duration_ms)}</span>
        </div>
      )}

      {shown && (
        <DevicePicker
          current={shown.device}
          busy={busy}
          onSelect={(deviceId) => onAct("/api/transfer", { device_id: deviceId })}
        />
      )}
    </Card>
  );
}
