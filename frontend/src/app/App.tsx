import { useEffect, useState } from "react";
import { GamePage } from "../pages/game/GamePage";
import { NowPlayingPage } from "../pages/now-playing/NowPlayingPage";

type Tab = "game" | "now";
const tabFromHash = (): Tab => (location.hash === "#now" ? "now" : "game");

function Tabs({ tab }: { tab: Tab }) {
  const item = (t: Tab, href: string, label: string) => (
    <a
      href={href}
      aria-current={tab === t ? "page" : undefined}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === t ? "bg-white/15 text-white" : "text-zinc-400 hover:text-zinc-200"}`}
    >
      {label}
    </a>
  );
  return (
    <nav className="flex justify-center pt-4">
      <div className="flex gap-1 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
        {item("game", "#", "Game")}
        {item("now", "#now", "Now playing")}
      </div>
    </nav>
  );
}

export default function App() {
  const [tab, setTab] = useState(tabFromHash);
  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <>
      <Tabs tab={tab} />
      {tab === "now" ? <NowPlayingPage /> : <GamePage />}
    </>
  );
}
