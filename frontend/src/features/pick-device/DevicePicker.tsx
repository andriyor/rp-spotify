import { useState } from "react";
import { api } from "../../shared/api/client";
import { Button } from "../../shared/ui/ui";
import type { CurrentDevice, Device } from "./model";

export function DevicePicker({
  current,
  busy,
  onSelect,
}: {
  current: CurrentDevice;
  busy: boolean;
  onSelect: (deviceId: string) => Promise<boolean>;
}) {
  const [devices, setDevices] = useState<Array<Device> | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      setDevices((await api<{ devices: Array<Device> }>("/api/devices")).devices);
    } catch (error_) {
      setError((error_ as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm text-zinc-400">Speaker</h3>
          <p className="speaker truncate font-semibold">
            {current?.name ?? "The active Spotify device"}
          </p>
        </div>
        {devices === null && (
          <Button variant="ghost" className="shrink-0 py-2 text-sm" onClick={load}>
            Change
          </Button>
        )}
      </div>
      {devices !== null && (
        <div className="devices flex flex-col gap-2">
          {devices.length === 0 && (
            <p className="text-sm text-zinc-500">
              No devices found. Open Spotify on the device you want, then refresh.
            </p>
          )}
          {devices.map((d) => (
            <Button
              key={d.id}
              variant="ghost"
              className="flex flex-col items-start gap-0.5 text-left"
              disabled={busy || d.is_restricted || d.id === current?.id}
              onClick={async () => {
                if (await onSelect(d.id)) {
                  setDevices(null);
                }
              }}
            >
              <span className="w-full truncate">{d.name}</span>
              <small className="text-xs font-normal text-zinc-400">
                {d.type}
                {d.is_restricted && " · can’t be controlled"}
                {d.id === current?.id && " · current"}
              </small>
            </Button>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" className="py-2 text-sm" onClick={load}>
              Refresh
            </Button>
            <Button variant="ghost" className="py-2 text-sm" onClick={() => setDevices(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
