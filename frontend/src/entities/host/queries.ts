import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "../../shared/api/client";

export type Me = { name: string; image: string | null; room: string | null };

export const ME_KEY = ["me"];

// The logged-in host, or null when this browser isn't logged in with Spotify.
export const useMe = () =>
  useQuery({
    queryKey: ME_KEY,
    queryFn: () =>
      api<Me>("/api/me").catch((error) => {
        if (error instanceof ApiError && error.status === 401) {
          return null;
        }
        throw error;
      }),
  });

export const roomHref = (code: string) => `#/r/${encodeURIComponent(code)}`;
