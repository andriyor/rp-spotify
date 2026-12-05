import {
  Car,
  Cast,
  Check,
  ChevronDown,
  Gamepad2,
  Laptop,
  type LucideIcon,
  RefreshCw,
  Smartphone,
  Speaker,
  Tablet,
  Tv,
} from "lucide-react";
import { useState } from "react";
import { api } from "../../shared/api/client";
import { Button } from "../../shared/ui/ui";
import type { CurrentDevice, Device } from "./model";

// Spotify's device types; anything else (a speaker, an AVR, a librespot box) shows as a speaker.
const DEVICE_ICONS = {
  computer: Laptop,
  smartphone: Smartphone,
  tablet: Tablet,
  tv: Tv,
  stb: Tv,
  castvideo: Cast,
  castaudio: Cast,
  automobile: Car,
  gameconsole: Gamepad2,
} satisfies Record<string, LucideIcon>;

function DeviceIcon({ type, className }: { type?: string; className: string }) {
  const key = (type ?? "").toLowerCase();
  const Icon = key in DEVICE_ICONS ? DEVICE_ICONS[key as keyof typeof DEVICE_ICONS] : Speaker;
  return <Icon className={className} />;
}

export function DevicePicker({
  current,
  busy,
  onSelect,
  compact = false,
}: {
  current: CurrentDevice;
  busy: boolean;
  onSelect: (deviceId: string) => Promise<boolean>;
  // Just an icon button, with the list dropping down over the nearest positioned parent (a phone's player card).
  compact?: boolean;
}) {
  const [devices, setDevices] = useState<Array<Device> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const open = devices !== null;

  async function load() {
    setError("");
    setLoading(true);
    try {
      setDevices((await api<{ devices: Array<Device> }>("/api/devices")).devices);
    } catch (error_) {
      setError((error_ as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const list = open && (
    <div className="devices flex flex-col gap-1 rounded-2xl bg-black/20 p-1.5 ring-1 ring-white/5">
      {devices.length === 0 && (
        <p className="p-2 text-sm text-zinc-500">
          No devices found. Open Spotify on the device you want, then refresh.
        </p>
      )}
      {devices.map((d) => {
        const isCurrent = d.id === current?.id;
        return (
          <button
            type="button"
            key={d.id}
            disabled={busy || d.is_restricted || isCurrent}
            onClick={async () => {
              if (await onSelect(d.id)) {
                setDevices(null);
              }
            }}
            className={`flex items-center gap-3 rounded-xl p-2 text-left transition enabled:hover:bg-white/5 disabled:cursor-default ${isCurrent ? "bg-emerald-400/10" : ""} ${d.is_restricted ? "opacity-40" : ""}`}
          >
            <DeviceIcon
              type={d.type}
              className={`size-5 shrink-0 ${isCurrent ? "text-emerald-300" : "text-zinc-400"}`}
            />
            <span className="min-w-0 flex-1">
              <span className={`block truncate font-medium ${isCurrent ? "text-emerald-200" : ""}`}>
                {d.name}
              </span>
              <span className="block text-xs text-zinc-500">
                {d.is_restricted ? "Can’t be controlled" : isCurrent ? "Playing here" : d.type}
              </span>
            </span>
            {isCurrent && <Check className="size-4 shrink-0 text-emerald-300" />}
          </button>
        );
      })}
      <Button
        variant="ghost"
        className="mt-1 flex items-center justify-center gap-2 py-2 text-sm"
        disabled={loading}
        onClick={load}
      >
        <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
        Refresh
      </Button>
    </div>
  );
  const errorText = error && (
    <p role="alert" className="text-sm text-rose-400">
      {error}
    </p>
  );
  const toggle = () => (open ? setDevices(null) : void load());

  if (compact) {
    return (
      <>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`Speaker: ${current?.name ?? "the active Spotify device"}. Change`}
          title={current?.name ?? "Speaker"}
          disabled={loading}
          onClick={toggle}
          className={`grid size-12 place-items-center rounded-2xl transition ${open ? "bg-emerald-400/20 text-emerald-200" : "bg-white/5 text-emerald-300 hover:bg-white/10"}`}
        >
          {loading ? (
            <RefreshCw className="size-5 animate-spin" />
          ) : (
            <DeviceIcon type={current?.type} className="size-5" />
          )}
        </button>
        {(list || errorText) && (
          <div className="absolute inset-x-3 top-full z-30 mt-2 flex flex-col gap-2 rounded-2xl bg-zinc-900 p-2 shadow-2xl ring-1 shadow-black/60 ring-white/10">
            <p className="px-2 pt-1 text-xs text-zinc-400">Play on</p>
            {list}
            {errorText}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        disabled={loading}
        onClick={toggle}
        className="flex items-center gap-3 rounded-2xl p-1 text-left transition hover:bg-white/5"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
          <DeviceIcon type={current?.type} className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-zinc-400">{current ? "Playing on" : "Speaker"}</span>
          <span className="speaker block truncate font-semibold">
            {current?.name ?? "The active Spotify device"}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/5 px-3 py-1.5 text-sm font-semibold text-zinc-200 ring-1 ring-white/10">
          {loading ? <RefreshCw className="size-4 animate-spin" /> : "Change"}
          {!loading && <ChevronDown className={`size-4 transition ${open ? "rotate-180" : ""}`} />}
        </span>
      </button>

      {list}
      {errorText}
    </div>
  );
}
