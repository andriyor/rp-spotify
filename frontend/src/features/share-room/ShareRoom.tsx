import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { roomHref } from "../../entities/host/queries";
import { Button } from "../../shared/ui/ui";

// The room's link for the host to send: the phone's share sheet where there is one, else copy.
export function ShareRoom({ code }: { code: string }) {
  const link = `${location.origin}/${roomHref(code)}`;
  const [copied, setCopied] = useState(false);
  async function share() {
    if (navigator.share) {
      await navigator.share({ title: "Join my music game", url: link }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white/5 p-2 pl-4 ring-1 ring-white/10">
      <span className="min-w-0 flex-1 truncate text-sm text-zinc-300" title={link}>
        {link}
      </span>
      <Button
        variant="ghost"
        className="flex shrink-0 items-center gap-1.5 py-2 text-sm"
        onClick={() => void share()}
      >
        {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
        {copied ? "Copied" : "Share link"}
      </Button>
    </div>
  );
}
