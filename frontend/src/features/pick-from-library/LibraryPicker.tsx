import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Library, Play } from "lucide-react";
import { useState } from "react";
import { api, type Body } from "../../shared/api/client";
import { Button, ErrorBox, FoldCard } from "../../shared/ui/ui";

type Collection = { uri: string; name: string; image: string | null; by: string | null };
// albums is null for a login from before saved albums were asked for.
type LibraryData = { playlists: Array<Collection>; albums: Array<Collection> | null };
// image: the song's album cover in a playlist; null in an album, where every row would show the same one.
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
        {item.by && <span className="block truncate text-xs text-zinc-500">{item.by}</span>}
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
      <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">{title}</h3>
      {items.length === 0 && <p className="text-zinc-500">None saved.</p>}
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
}: {
  collection: Collection;
  busy: boolean;
  onAct: (path: string, body?: Body) => Promise<boolean>;
  onBack: () => void;
}) {
  const tracks = useQuery({
    queryKey: ["library-tracks", collection.uri],
    queryFn: () =>
      api<{ tracks: Array<LibraryTrack> }>(
        `/api/library/tracks?uri=${encodeURIComponent(collection.uri)}`,
      ).then((d) => d.tracks),
    staleTime: LIBRARY_STALE_MS,
  });
  const play = (trackUri?: string) =>
    void onAct("/api/play-in-context", {
      context_uri: collection.uri,
      ...(trackUri && { track_uri: trackUri }),
    });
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
        <span className="min-w-0 flex-1 truncate font-semibold text-zinc-100">
          {collection.name}
        </span>
        <Button
          className="flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-sm"
          disabled={busy}
          onClick={() => play()}
        >
          <Play className="size-4" fill="currentColor" />
          Play
        </Button>
      </div>
      {tracks.isPending && <p className="text-zinc-500">Loading songs…</p>}
      {tracks.error && <ErrorBox message={tracks.error.message} />}
      {tracks.data && (
        <ol className="flex max-h-96 flex-col overflow-y-auto">
          {tracks.data.map((t, i) => (
            <li key={`${t.uri}-${i}`}>
              <button
                type="button"
                disabled={busy}
                onClick={() => play(t.uri)}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition enabled:hover:bg-white/5 disabled:opacity-50"
              >
                {t.image ? (
                  <img src={t.image} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="w-6 shrink-0 text-right text-xs text-zinc-500 tabular-nums">
                    {i + 1}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-zinc-100">{t.name}</span>
                  <span className="block truncate text-xs text-zinc-500">{t.artists}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// Start a song from the host's own playlists or saved albums.
export function LibraryPicker({
  busy,
  onAct,
}: {
  busy: boolean;
  onAct: (path: string, body?: Body) => Promise<boolean>;
}) {
  const [picked, setPicked] = useState<Collection | null>(null);
  const library = useQuery({
    queryKey: ["library"],
    queryFn: () => api<LibraryData>("/api/library"),
    staleTime: LIBRARY_STALE_MS,
  });
  return (
    <FoldCard
      id="library"
      icon={Library}
      label="Your library"
      title={picked?.name ?? "Play from a playlist or album"}
      tone="emerald"
    >
      {library.isPending && <p className="text-zinc-500">Loading your library…</p>}
      {library.error && <ErrorBox message={library.error.message} />}
      {picked ? (
        <Tracks collection={picked} busy={busy} onAct={onAct} onBack={() => setPicked(null)} />
      ) : (
        library.data && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Section title="Playlists" items={library.data.playlists} onPick={setPicked} />
            {library.data.albums ? (
              <Section title="Albums" items={library.data.albums} onPick={setPicked} />
            ) : (
              <p className="text-zinc-500">Log out and in again to see your saved albums.</p>
            )}
          </div>
        )
      )}
    </FoldCard>
  );
}
