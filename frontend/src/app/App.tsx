import { House } from "lucide-react";
import { useEffect, useState } from "react";
import { roomHref, useMe } from "../entities/host/queries";
import { GamePage } from "../pages/game/GamePage";
import { HomePage } from "../pages/home/HomePage";
import { NowPlayingPage } from "../pages/now-playing/NowPlayingPage";
import { AccountBar } from "../widgets/account-bar/AccountBar";

// #/r/<code>: a room (anyone with the link); #now: the host's Now playing; anything else: home.
type Route = { page: "home" } | { page: "now" } | { page: "room"; code: string };

function routeFromHash(): Route {
  if (location.hash === "#now") {
    return { page: "now" };
  }
  const room = /^#\/r\/([\w-]+)$/.exec(location.hash);
  return room ? { page: "room", code: room[1] } : { page: "home" };
}

function TabLink({ active, href, label }: { active: boolean; href: string; label: string }) {
  return (
    <a
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${active ? "bg-white/15 text-white" : "text-zinc-400 hover:text-zinc-200"}`}
    >
      {label}
    </a>
  );
}

// Shown away from home: a way back there, and a switch between the game and Now playing.
function Tabs({ route, room }: { route: Route; room: string | null }) {
  return (
    <nav className="flex items-center gap-2">
      <a
        href="#"
        title="Home"
        aria-label="Home"
        className="grid size-10 place-items-center rounded-full bg-white/5 text-zinc-300 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white"
      >
        <House className="size-4" />
      </a>
      <div className="flex gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
        <TabLink active={route.page === "room"} href={room ? roomHref(room) : "#"} label="Game" />
        <TabLink active={route.page === "now"} href="#now" label="Now playing" />
      </div>
    </nav>
  );
}

export default function App() {
  const [route, setRoute] = useState(routeFromHash);
  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // Only a logged-in host gets the tabs and Now playing; guests see their room alone.
  const host = useMe().data ?? null;

  return (
    <>
      {host && (
        <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 pt-4">
          {route.page === "home" ? <span /> : <Tabs route={route} room={host.room} />}
          <AccountBar host={host} />
        </header>
      )}
      {route.page === "room" ? (
        <GamePage key={route.code} code={route.code} />
      ) : route.page === "now" && host ? (
        <NowPlayingPage />
      ) : (
        <HomePage />
      )}
    </>
  );
}
