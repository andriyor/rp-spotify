import { BRAND_ICONS } from "./brandIcons";

// A link to where a fact came from, with that site's mark: Genius, MusicBrainz, LRCLIB, YouTube.
export type Source = "genius" | "musicbrainz" | "lrclib" | "youtube";
const PILL =
  "inline-flex w-fit items-center gap-2 rounded-full bg-white/5 py-1 pr-3 pl-1 text-xs font-medium text-zinc-200 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white";

function BrandMark({ source }: { source: Source }) {
  const icon = BRAND_ICONS[source];
  // The mark on a tile of the brand's colour, like the apps' own icons: readable on the dark theme.
  return (
    <span
      aria-hidden
      className="grid size-5 shrink-0 place-items-center rounded-full ring-1 ring-white/20"
      style={{ background: icon.color }}
    >
      {icon.path ? (
        <svg viewBox="0 0 24 24" className="size-3" fill={icon.ink}>
          <path d={icon.path} />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          className="size-4"
          fill={icon.ink}
          fontSize="9"
          fontWeight="800"
          textAnchor="middle"
          fontFamily="system-ui, sans-serif"
        >
          {icon.text?.map((t, i) => (
            <text key={t} x="12" y={11 + i * 8}>
              {t}
            </text>
          ))}
        </svg>
      )}
    </span>
  );
}

export function SourceLink({
  href,
  source,
  label,
}: {
  href: string;
  source: Source;
  label?: string;
}) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={PILL}>
      <BrandMark source={source} />
      <span>{label ?? `On ${BRAND_ICONS[source].name}`}</span>
    </a>
  );
}
