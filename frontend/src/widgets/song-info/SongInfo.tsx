import { Music } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { LyricsData } from "../../entities/song/model";
import { FoldCard, LongText } from "../../shared/ui/ui";

const SHOWN_RELATED = 3;

function Related({ songs }: { songs: LyricsData["relations"][number]["songs"] }) {
  const [all, setAll] = useState(false);
  const shown = all ? songs : songs.slice(0, SHOWN_RELATED);
  return (
    <>
      {shown.map((s, i) => (
        <span key={`${i}-${s.title}`}>
          {i > 0 && ", "}
          {s.url ? (
            <a
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-zinc-600 underline-offset-2 hover:text-white"
            >
              {s.title}
            </a>
          ) : (
            s.title
          )}
        </span>
      ))}
      {!all && songs.length > SHOWN_RELATED && (
        <button type="button" onClick={() => setAll(true)} className="ml-1 text-zinc-500 underline">
          +{songs.length - SHOWN_RELATED} more
        </button>
      )}
    </>
  );
}

type Row = { label: string; value: ReactNode };

function Rows({ rows }: { rows: Array<Row> }) {
  return (
    <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-1.5">
      {rows.map((r, i) => (
        <div key={`${i}-${r.label}`} className="contents">
          <dt className="text-zinc-500">{r.label}</dt>
          <dd className="text-zinc-200">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const credit = (c: LyricsData["credits"][number]) => ({
  label: c.label,
  value: <>{c.names.join(", ")}</>,
});

// "Sam Hardaker, Sia +2"
function names(list: Array<string>, shown = 2): string {
  return list.length > shown
    ? `${list.slice(0, shown).join(", ")} +${list.length - shown}`
    : list.join(", ");
}

// Credits, samples and covers, and the Genius description: what's behind the song. Folded to who wrote it and
// when it first came out.
export function SongInfo({ data }: { data: LyricsData }) {
  const writers = data.credits.find((c) => c.label === "Written by")?.names ?? [];
  const rows = [
    ...data.credits.map(credit),
    ...data.relations.map((r) => ({ label: r.type, value: <Related songs={r.songs} /> })),
  ];
  if (rows.length === 0 && !data.description && !data.released?.date) {
    return null;
  }
  const summary = [
    writers.length > 0 && names(writers),
    data.released?.date && `first released ${data.released.year}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <FoldCard
      id="song"
      icon={Music}
      label="Song"
      title="Credits and story"
      summary={summary || undefined}
      tone="emerald"
    >
      {data.released?.date && <p className="text-zinc-400">First released {data.released.date}</p>}
      {rows.length > 0 && <Rows rows={rows} />}
      {data.description && <LongText text={data.description} />}
    </FoldCard>
  );
}
