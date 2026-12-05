import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AudioLines, Check, Gamepad2, Headphones, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ME_KEY, roomHref, useMe } from "../../entities/host/queries";
import { ShareRoom } from "../../features/share-room/ShareRoom";
import { api } from "../../shared/api/client";
import { GITHUB_PATH } from "../../shared/ui/brandIcons";
import { Button, Card, ErrorBox, HeroIcon, Title } from "../../shared/ui/ui";

const LISTEN_FEATURES = [
  "Lyrics synced to the song, tap a line to jump there",
  "What the lines mean, from Genius",
  "Writers, producers, samples and covers",
  "The artist: where from, members, bio and genres",
  "The original release when a reissue or compilation plays",
  "The music video, and links to every source",
];

function Section({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
          <Icon className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-sm text-zinc-400">{text}</p>
        </div>
      </div>
      {children}
    </Card>
  );
}

// Hosts log in with Spotify to listen closely or start a game; guests come in through the room link instead.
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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-5 py-10">
      <div className="text-center">
        <HeroIcon icon={Headphones} />
        <Title>Listen closer, play together</Title>
        <p className="mt-2 text-zinc-400">
          {host
            ? "Everything plays on your Spotify. Listen closely, or start a game for friends."
            : "A Spotify companion for hearing what a song is about, and a guessing game for friends."}
        </p>
      </div>

      {me.error && <ErrorBox message={me.error.message} />}
      {newRoom.error && <ErrorBox message={newRoom.error.message} />}

      <Section
        icon={AudioLines}
        title="Now playing"
        text="Follow whatever your Spotify plays, with everything known about the song."
      >
        <ul className="flex flex-col gap-1 text-sm text-zinc-300">
          {LISTEN_FEATURES.map((f) => (
            <li key={f} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" />
              {f}
            </li>
          ))}
        </ul>
        {host && (
          <a
            href="#now"
            className="rounded-2xl bg-emerald-400 px-4 py-3 text-center font-semibold text-emerald-950 transition hover:bg-emerald-300"
          >
            Open Now playing
          </a>
        )}
      </Section>

      <Section
        icon={Gamepad2}
        title="Guessing game"
        text="Songs from a playlist play on your speaker; friends buzz in from any phone or computer. Players don’t need Spotify, just the room link."
      >
        {host &&
          (room ? (
            <>
              <a
                href={roomHref(room)}
                className="rounded-2xl bg-emerald-400 px-4 py-3 text-center font-semibold text-emerald-950 transition hover:bg-emerald-300"
              >
                Back to your room
              </a>
              <ShareRoom code={room} />
              <Button
                variant="ghost"
                className="text-sm"
                disabled={newRoom.isPending}
                onClick={() =>
                  window.confirm("Start a new room? The old link and its scores end.") &&
                  newRoom.mutate()
                }
              >
                New room
              </Button>
            </>
          ) : (
            <Button disabled={newRoom.isPending} onClick={() => newRoom.mutate()}>
              Create a room
            </Button>
          ))}
        {!host && (
          <p className="text-sm text-zinc-500">Got a link from the host? Just open it to join.</p>
        )}
      </Section>

      {!host && (
        <div className="flex flex-col gap-2">
          <a
            href="/api/login"
            className="rounded-2xl bg-emerald-400 px-4 py-3 text-center font-semibold text-emerald-950 transition hover:bg-emerald-300"
          >
            Log in with Spotify
          </a>
          <p className="text-center text-xs text-zinc-500">
            For Now playing and hosting a game. Only Spotify accounts added to this app can log in.
          </p>
        </div>
      )}

      <footer className="flex flex-col items-center gap-1 pt-4 text-center text-xs text-zinc-500">
        <a
          href="https://github.com/andriyor/spotify-guess"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-zinc-300 transition hover:bg-white/5 hover:text-white"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 fill-current">
            <path d={GITHUB_PATH} />
          </svg>
          andriyor/spotify-guess on GitHub
        </a>
        <p>
          Found a bug or have an idea?{" "}
          <a
            href="https://github.com/andriyor/spotify-guess/issues/new"
            target="_blank"
            rel="noreferrer"
            className="text-zinc-300 underline underline-offset-2 hover:text-white"
          >
            Open an issue
          </a>
        </p>
      </footer>
    </main>
  );
}
