import { Music } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { LyricsData } from "../../entities/song/model";
import { InfoHeading } from "../../shared/ui/ui";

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

// Always shown; the rest of the credits (players, engineers) fold away so a big studio song doesn't fill the page.
const MAIN_CREDITS = ["Written by", "Produced by"];

const credit = (c: LyricsData["credits"][number]) => ({
  label: c.label,
  value: <>{c.names.join(", ")}</>,
});

// Credits, samples and covers, and the Genius description: what's behind the song.
export function SongInfo({ data }: { data: LyricsData }) {
  const rows = [
    ...data.credits.filter((c) => MAIN_CREDITS.includes(c.label)).map(credit),
    ...data.relations.map((r) => ({ label: r.type, value: <Related songs={r.songs} /> })),
  ];
  const more = data.credits.filter((c) => !MAIN_CREDITS.includes(c.label)).map(credit);
  if (rows.length === 0 && more.length === 0 && !data.description && !data.released?.date) {
    return null;
  }
  return (
    <section
      aria-label="About the song"
      className="flex flex-col gap-3 rounded-2xl border-l-2 border-emerald-400/60 bg-white/5 p-4 text-sm ring-1 ring-white/10"
    >
      {/* The player above already names the song; the heading says what the card is and when it first came out. */}
      <InfoHeading
        icon={Music}
        label="Song"
        title="Credits and story"
        subtitle={data.released?.date ? `First released ${data.released.date}` : undefined}
        tone="emerald"
      />
      {rows.length > 0 && <Rows rows={rows} />}
      {more.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-zinc-300">
            All credits ({more.length} more)
          </summary>
          <div className="mt-2">
            <Rows rows={more} />
          </div>
        </details>
      )}
      {data.description && (
        <details>
          <summary className="cursor-pointer font-semibold text-zinc-300">
            The story behind it
          </summary>
          <p className="mt-2 leading-relaxed whitespace-pre-line text-zinc-400">
            {data.description}
          </p>
        </details>
      )}
    </section>
  );
}
