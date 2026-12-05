import { MicVocal, Users } from "lucide-react";
import type { ArtistInfo } from "../../entities/artist/model";
import { SourceLink } from "../../shared/ui/SourceLink";
import { InfoHeading } from "../../shared/ui/ui";

const year = (date: string | null | undefined) => date?.slice(0, 4) ?? null;

// The heading says what kind of artist it is: MusicBrainz's "Group" reads better as Band; other types
// (Orchestra, Choir…) keep their own name, and a person or unknown type is an Artist.
function kind(type: string | null | undefined) {
  if (type === "Group") {
    return { label: "Band", icon: Users };
  }
  if (!type || type === "Person" || type === "Other") {
    return { label: "Artist", icon: MicVocal };
  }
  return { label: type, icon: Users };
}

// "London, United Kingdom · 1997–now", or "Compton, United States · born 1987".
function artistFacts(a: ArtistInfo): Array<string> {
  const place = [...new Set([a.begin_area, a.area].filter(Boolean))].join(", ");
  const [begin, end] = [year(a.begin), year(a.end)];
  const years =
    a.type === "Person"
      ? begin && (a.ended ? `${begin}–${end ?? "?"}` : `born ${begin}`)
      : begin && `${begin}–${a.ended ? (end ?? "ended") : "now"}`;
  return [place, years].filter((x): x is string => !!x);
}

export function ArtistCard({ artist: a }: { artist: ArtistInfo }) {
  const facts = artistFacts(a);
  const unique = (ended: boolean) => [
    ...new Set((a.members ?? []).filter((m) => m.ended === ended).map((m) => m.name)),
  ];
  // Someone who left and rejoined counts as current.
  const current = unique(false);
  const past = unique(true).filter((n) => !current.includes(n));
  if (facts.length === 0 && !a.bio && current.length + past.length === 0) {
    return null;
  }
  return (
    <section
      aria-label={`About ${a.name}`}
      className="flex flex-col gap-3 rounded-2xl border-l-2 border-fuchsia-400/60 bg-white/5 p-4 text-sm ring-1 ring-white/10"
    >
      <InfoHeading
        icon={kind(a.type).icon}
        label={kind(a.type).label}
        title={a.name}
        subtitle={facts.join(" · ") || undefined}
        tone="fuchsia"
      />
      {(current.length > 0 || past.length > 0) && (
        <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-1.5">
          {current.length > 0 && (
            <div className="contents">
              <dt className="text-zinc-500">Members</dt>
              <dd className="text-zinc-200">{current.join(", ")}</dd>
            </div>
          )}
          {past.length > 0 && (
            <div className="contents">
              <dt className="text-zinc-500">Past members</dt>
              <dd className="text-zinc-200">{past.join(", ")}</dd>
            </div>
          )}
        </dl>
      )}
      {a.bio && (
        <details>
          <summary className="cursor-pointer font-semibold text-zinc-300">Bio</summary>
          <p className="mt-2 leading-relaxed whitespace-pre-line text-zinc-400">{a.bio}</p>
        </details>
      )}
      {(a.genius_artist_url || a.musicbrainz_url) && (
        <div className="flex flex-wrap gap-4">
          {a.genius_artist_url && <SourceLink href={a.genius_artist_url} source="genius" />}
          {a.musicbrainz_url && <SourceLink href={a.musicbrainz_url} source="musicbrainz" />}
        </div>
      )}
    </section>
  );
}
