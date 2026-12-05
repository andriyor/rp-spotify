import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { ME_KEY, type Me } from "../../entities/host/queries";
import { api } from "../../shared/api/client";
import { Avatar } from "../../shared/ui/ui";

// Who is logged in, on every page: the Spotify account songs play on, and the way out.
export function AccountBar({ host }: { host: Me }) {
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: () => api("/api/logout", {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      location.hash = "";
    },
  });
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-full bg-white/5 p-1 ring-1 ring-white/10">
      {host.image ? (
        <img
          src={host.image}
          alt=""
          title={`Logged in with Spotify as ${host.name}`}
          className="size-8 shrink-0 rounded-full object-cover"
        />
      ) : (
        <Avatar name={host.name} />
      )}
      {/* On a phone only the picture shows; the name stays for screen readers. */}
      <div className="sr-only min-w-0 leading-tight sm:not-sr-only">
        <p className="max-w-40 truncate text-sm font-semibold">{host.name}</p>
        <p className="flex items-center gap-1 text-[11px] text-emerald-300">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />
          Logged in with Spotify
        </p>
      </div>
      <button
        type="button"
        title="Log out"
        aria-label="Log out"
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
        className="grid size-8 shrink-0 place-items-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
