import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Library, Play } from "lucide-react";
import { useState } from "react";
import { api, type Body } from "../../shared/api/client";
import { clock } from "../../shared/lib/clock";
import { Button, ErrorBox } from "../../shared/ui/ui";

type Collection = { uri: string; name: string; image: string | null; by: string | null };
// albums is null for a login from before saved albums were asked for.
type LibraryData = { playlists: Array<Collection>; albums: Array<Collection> | null };
// image: the song's album cover in a playlist; null in an album, whose own cover is shown instead.
type LibraryTrack = {
  uri: string;
  name: string;
  artists: string;
  duration_ms: number;
  image: string | null;
};

const LIBRARY_STALE_MS = 5 * 60_000;

function Row({ item, onClick }: { item: Collection; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white/5"
    >
      {item.image ? (
        <img src={item.image} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
      ) : (
        <span className="size-10 shrink-0 rounded-lg bg-white/5" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-zinc-100">{item.name}</span>
        {item.by && <span className="block truncate text-xs text-zinc-400">{item.by}</span>}
      </span>
    </button>
  );
}

function Section({
  title,
  items,
  onPick,
}: {
  title: string;
  items: Array<Collection>;
  onPick: (c: Collection) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="px-2 text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">
        {title}
      </h3>
      {items.length === 0 && <p className="text-zinc-400">None saved.</p>}
      <div className="flex max-h-72 flex-col overflow-y-auto">
        {items.map((c) => (
          <Row key={c.uri} item={c} onClick={() => onPick(c)} />
        ))}
      </div>
    </div>
  );
}

// The songs of one playlist or album: a tap plays that song and the rest of the collection after it.
function Tracks({
  collection,
  busy,
  onAct,
  onBack,
  onPlayed,
}: {
  collection: Collection;
  busy: boolean;
  onAct: (path: string, body?: Body) => Promise<boolean>;
  onBack: () => void;
  onPlayed: () => void;
}) {
  const tracks = useQuery({
    queryKey: ["library-tracks", collection.uri],
    queryFn: () =>
      api<{ tracks: Array<LibraryTrack> }>(
        `/api/library/tracks?uri=${encodeURIComponent(collection.uri)}`,
      ).then((d) => d.tracks),
    staleTime: LIBRARY_STALE_MS,
  });
  const play = async (trackUri?: string) => {
    const ok = await onAct("/api/play-in-context", {
      context_uri: collection.uri,
      ...(trackUri && { track_uri: trackUri }),
    });
    if (ok) {
      onPlayed();
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to the library"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-white/5 hover:bg-white/10"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">
            {collection.uri.startsWith("spotify:album:") ? "Album" : "Playlist"}
          </span>
          <span className="block truncate text-base font-bold text-zinc-100">
            {collection.name}
          </span>
          {collection.by && (
            <span className="block truncate text-xs text-zinc-400">{collection.by}</span>
          )}
        </span>
        <Button
          className="flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-sm"
          disabled={busy}
          onClick={() => void play()}
        >
          <Play className="size-4" fill="currentColor" />
          Play
        </Button>
      </div>
      {tracks.isPending && <p className="text-zinc-400">Loading songs…</p>}
      {tracks.error && <ErrorBox message={tracks.error.message} />}
      {tracks.data && (
        <ol className="flex flex-col">
          {tracks.data.map((t, i) => (
            <li key={`${t.uri}-${i}`}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void play(t.uri)}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition enabled:hover:bg-white/5 disabled:opacity-50"
              >
                {(t.image ?? collection.image) ? (
                  <img
                    src={t.image ?? collection.image ?? undefined}
                    alt=""
                    className="size-10 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="w-10 shrink-0 text-center text-xs text-zinc-400 tabular-nums">
                    {i + 1}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-zinc-100">{t.name}</span>
                  <span className="block truncate text-xs text-zinc-400">{t.artists}</span>
                </span>
                <span className="shrink-0 text-xs text-zinc-400 tabular-nums">
                  {clock(t.duration_ms)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

type Props = { busy: boolean; onAct: (path: string, body?: Body) => Promise<boolean> };

// The host's playlists and saved albums, then the songs of the one picked.
function LibraryBrowser({ busy, onAct, onPlayed }: Props & { onPlayed: () => void }) {
  const [picked, setPicked] = useState<Collection | null>(null);
  const library = useQuery({
    queryKey: ["library"],
    queryFn: () => api<LibraryData>("/api/library"),
    staleTime: LIBRARY_STALE_MS,
  });
  if (picked) {
    return (
      <Tracks
        collection={picked}
        busy={busy}
        onAct={onAct}
        onBack={() => setPicked(null)}
        onPlayed={onPlayed}
      />
    );
  }
  return (
    <>
      {library.isPending && <p className="text-zinc-400">Loading your library…</p>}
      {library.error && <ErrorBox message={library.error.message} />}
      {library.data && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Section title="Playlists" items={library.data.playlists} onPick={setPicked} />
          {library.data.albums ? (
            <Section title="Albums" items={library.data.albums} onPick={setPicked} />
          ) : (
            <p className="text-zinc-400">Log out and in again to see your saved albums.</p>
          )}
        </div>
      )}
    </>
  );
}

// Nothing is playing: the library is the next step, so it shows in full.
export function LibraryInline(props: Props) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-3 text-sm ring-1 ring-white/10">
      <h2 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
        Play from your library
      </h2>
      <LibraryBrowser {...props} onPlayed={() => {}} />
    </section>
  );
}

// An icon button beside the speaker's; the library drops down over the player card (its positioned parent) and
// closes once a song starts.
export function LibraryButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-label="Play from your library"
        title="Your library"
        onClick={() => setOpen(!open)}
        className={`grid size-12 shrink-0 place-items-center rounded-2xl transition ${open ? "bg-emerald-400/20 text-emerald-200" : "bg-white/5 text-emerald-300 hover:bg-white/10"}`}
      >
        <Library className="size-5" />
      </button>
      {open && (
        <div className="absolute inset-x-3 top-full z-30 mt-2 flex max-h-[70vh] flex-col gap-3 overflow-y-auto rounded-2xl bg-zinc-900 p-3 text-sm shadow-2xl ring-1 shadow-black/60 ring-white/10">
          <LibraryBrowser {...props} onPlayed={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}
