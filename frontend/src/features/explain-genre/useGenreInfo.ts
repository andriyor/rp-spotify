import { useState } from "react";
import { api, ApiError } from "../../shared/api/client";

type GenreInfo = { summary: string; url: string | null };

// Tap a genre pill to read what the genre is (Wikipedia, through the backend); lookups are kept for the session.
export function useGenreInfo() {
  const [openGenre, setOpenGenre] = useState<string | null>(null);
  // null: Wikipedia has no article; 'error': the lookup failed, so tapping again retries.
  const [genreInfo, setGenreInfo] = useState<Record<string, GenreInfo | null | "error">>({});
  function toggleGenre(g: string) {
    const failed = genreInfo[g] === "error";
    setOpenGenre(openGenre === g && !failed ? null : g);
    if (g in genreInfo && !failed) {
      return;
    }
    setGenreInfo((cur) => {
      const next = { ...cur };
      delete next[g]; // back to "Looking up…" while retrying
      return next;
    });
    api<GenreInfo>(`/api/genre?name=${encodeURIComponent(g)}`)
      .then((d) => setGenreInfo((cur) => ({ ...cur, [g]: d })))
      .catch((error) =>
        setGenreInfo((cur) => ({
          ...cur,
          [g]: error instanceof ApiError && error.status === 404 ? null : "error",
        })),
      );
  }
  return { openGenre, info: openGenre ? genreInfo[openGenre] : undefined, toggleGenre };
}
