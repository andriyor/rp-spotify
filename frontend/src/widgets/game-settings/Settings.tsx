import type { FormEvent } from "react";
import type { GameState } from "../../entities/game/model";
import type { Act } from "../../entities/game/useGame";
import { DevicePicker } from "../../features/pick-device/DevicePicker";
import { Button, Card, Input } from "../../shared/ui/ui";

// Between rounds: speaker, playlist and new game, in a card that opens itself when no playlist is set.
export function Settings({ state: s, busy, act }: { state: GameState; busy: boolean; act: Act }) {
  async function setPlaylist(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (await act("/api/playlist", { url: String(new FormData(form).get("url")) })) {
      form.reset();
    }
  }

  return (
    <Card pad={false}>
      <details open={!s.playlist} className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-3xl p-5 text-sm font-semibold tracking-widest text-zinc-400 uppercase focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/60">
          Game settings
          <span aria-hidden="true" className="transition group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="flex flex-col gap-5 px-5 pb-5">
          <DevicePicker
            current={s.device}
            busy={busy}
            onSelect={(device_id) => act("/api/device", { device_id })}
          />
          <form onSubmit={setPlaylist} className="flex flex-col gap-2">
            <label htmlFor="url" className="text-sm text-zinc-400">
              {s.playlist ? "Change playlist" : "Playlist link"}
            </label>
            <Input id="url" name="url" placeholder="https://open.spotify.com/playlist/…" required />
            <Button type="submit" variant="ghost" disabled={busy}>
              Use playlist
            </Button>
          </form>
          {s.round > 0 && (
            <Button
              variant="ghost"
              className="text-rose-300"
              onClick={() => window.confirm("Reset everyone’s score to 0?") && act("/api/new-game")}
              disabled={busy}
            >
              New game
            </Button>
          )}
        </div>
      </details>
    </Card>
  );
}
