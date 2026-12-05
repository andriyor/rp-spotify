import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ME_KEY, roomHref, useMe } from "../../entities/host/queries";
import { ShareRoom } from "../../features/share-room/ShareRoom";
import { api } from "../../shared/api/client";
import { Button, Card, ErrorBox, Title } from "../../shared/ui/ui";

// Hosts log in with Spotify and start a room; guests come in through the room link instead.
export function HomePage() {
  const queryClient = useQueryClient();
  const me = useMe();
  const newRoom = useMutation({
    mutationFn: () => api<{ code: string }>("/api/room", {}),
    onSuccess: async ({ code }) => {
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      location.hash = roomHref(code);
    },
  });
  const logout = useMutation({
    mutationFn: () => api("/api/logout", {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });

  if (me.isPending) {
    return (
      <main className="grid min-h-dvh place-items-center text-zinc-400" aria-busy="true">
        Loading…
      </main>
    );
  }
  const host = me.data;
  const room = host?.room ?? null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-5 py-10">
      <div className="text-center">
        <div aria-hidden="true" className="mb-4 text-6xl">
          🎧
        </div>
        <Title />
        <p className="mt-2 text-zinc-400">
          {host
            ? `Logged in as ${host.name}. Songs play on your Spotify.`
            : "Guess the song before everyone else. Got a link from the host? Just open it."}
        </p>
      </div>

      {me.error && <ErrorBox message={me.error.message} />}
      {newRoom.error && <ErrorBox message={newRoom.error.message} />}

      <Card className="flex flex-col gap-3">
        {host ? (
          <>
            {room && (
              <>
                <a
                  href={roomHref(room)}
                  className="text-center font-semibold text-emerald-300 underline"
                >
                  Back to your room
                </a>
                <ShareRoom code={room} />
              </>
            )}
            <Button
              variant={room ? "ghost" : "primary"}
              disabled={newRoom.isPending}
              onClick={() =>
                (!room || window.confirm("Start a new room? The old link and its scores end.")) &&
                newRoom.mutate()
              }
            >
              {room ? "New room" : "Create a room"}
            </Button>
            <Button variant="ghost" className="text-sm" onClick={() => logout.mutate()}>
              Log out
            </Button>
          </>
        ) : (
          <>
            <a
              href="/api/login"
              className="rounded-2xl bg-emerald-400 px-4 py-3 text-center font-semibold text-emerald-950 transition hover:bg-emerald-300"
            >
              Host: log in with Spotify
            </a>
            <p className="text-center text-xs text-zinc-500">
              Only Spotify accounts added to this app can host. Players don’t need Spotify.
            </p>
          </>
        )}
      </Card>
    </main>
  );
}
