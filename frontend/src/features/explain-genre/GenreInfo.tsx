import type { useGenreInfo } from "./useGenreInfo";

type Genres = ReturnType<typeof useGenreInfo>;

export function GenrePills({
  genres,
  openGenre,
  toggleGenre,
}: { genres: Array<string> } & Pick<Genres, "openGenre" | "toggleGenre">) {
  if (genres.length === 0) {
    return null;
  }
  return (
    // One line on a phone that scrolls sideways, fading out on the right so a chip cut there reads as "more" (the end
    // padding lets the last one scroll clear of the fade); wrapped from tablet width.
    <ul
      aria-label="Genres"
      className="mt-1.5 flex gap-1.5 overflow-x-auto mask-r-from-85% pr-6 [scrollbar-width:none] sm:flex-wrap sm:overflow-hidden sm:mask-none sm:pr-0"
    >
      {genres.map((g) => (
        <li key={g} className="shrink-0">
          <button
            type="button"
            aria-expanded={openGenre === g}
            aria-controls="genre-info"
            title="What is this genre?"
            onClick={() => toggleGenre(g)}
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap capitalize ring-1 ring-inset transition ${openGenre === g ? "bg-fuchsia-400 text-fuchsia-950 ring-fuchsia-300" : "bg-fuchsia-400/15 text-fuchsia-200 ring-fuchsia-400/30 hover:bg-fuchsia-400/25"}`}
          >
            {g}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function GenrePanel({
  genres,
  openGenre,
  info,
}: { genres: Array<string> } & Pick<Genres, "openGenre" | "info">) {
  if (!openGenre || !genres.includes(openGenre)) {
    return null;
  }
  return (
    <div
      id="genre-info"
      role="region"
      aria-label={`About ${openGenre}`}
      className="rounded-2xl bg-fuchsia-400/10 p-3 text-sm ring-1 ring-fuchsia-400/20"
    >
      {info === undefined ? (
        <p className="text-zinc-400">Looking up {openGenre}…</p>
      ) : info === null ? (
        <p className="text-zinc-400">No Wikipedia article found for {openGenre}.</p>
      ) : info === "error" ? (
        <p className="text-zinc-400">Couldn’t reach Wikipedia. Tap the genre again to retry.</p>
      ) : (
        <>
          <p className="line-clamp-4 leading-relaxed text-zinc-200">{info.summary}</p>
          {info.url && (
            <a
              href={info.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-xs text-fuchsia-300 underline"
            >
              Read more on Wikipedia
            </a>
          )}
        </>
      )}
    </div>
  );
}
