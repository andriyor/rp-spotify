import { useQuery } from "@tanstack/react-query";
import { api } from "../../shared/api/client";
import type { ArtistInfo } from "./model";

// MusicBrainz fails now and then; try again a few times, then go without genres and facts.
export const useArtist = (name: string | null) =>
  useQuery({
    queryKey: ["artist", name],
    queryFn: () => api<ArtistInfo>(`/api/artist?name=${encodeURIComponent(name ?? "")}`),
    enabled: name !== null,
    staleTime: Infinity,
    retry: 3,
    retryDelay: 5000,
  });
