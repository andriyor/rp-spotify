import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, ApiError } from "../../shared/api/client";

type GenreInfo = { summary: string; url: string | null };

const genreKey = (g: string | null) => ["genre", g];

// Tap a genre pill to read what the genre is (Wikipedia, through the backend); lookups are kept for the session.
export function useGenreInfo() {
  const queryClient = useQueryClient();
  const [openGenre, setOpenGenre] = useState<string | null>(null);
  const query = useQuery({
    queryKey: genreKey(openGenre),
    // null: Wikipedia has no article.
    queryFn: () =>
      api<GenreInfo>(`/api/genre?name=${encodeURIComponent(openGenre ?? "")}`).catch((error) => {
        if (error instanceof ApiError && error.status === 404) {
          return null;
        }
        throw error;
      }),
    enabled: openGenre !== null,
    staleTime: Infinity,
  });

  function toggleGenre(g: string) {
    // A failed lookup is looked up again when tapped, showing "Looking up…" meanwhile.
    if (queryClient.getQueryState(genreKey(g))?.status === "error") {
      void queryClient.resetQueries({ queryKey: genreKey(g) });
      setOpenGenre(g);
      return;
    }
    setOpenGenre(openGenre === g ? null : g);
  }

  const info = query.isError ? ("error" as const) : query.data;
  return { openGenre, info, toggleGenre };
}
