import { ChevronDown, type LucideIcon } from "lucide-react";
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  useState,
} from "react";
import { useStoredState } from "../lib/useStoredState";

type Variant = "primary" | "buzz" | "ghost" | "good" | "bad";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-emerald-400 text-emerald-950 hover:bg-emerald-300",
  buzz: "bg-linear-to-b from-orange-400 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-950/50 hover:brightness-110",
  ghost: "bg-white/5 text-zinc-200 ring-1 ring-white/10 hover:bg-white/10",
  good: "bg-emerald-400 text-emerald-950 hover:bg-emerald-300",
  bad: "bg-rose-500 text-white hover:bg-rose-400",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-2xl px-4 py-3 font-semibold transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/60 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Card({
  children,
  className = "",
  pad = true,
  ref,
}: {
  children: ReactNode;
  className?: string;
  pad?: boolean;
  ref?: Ref<HTMLElement>;
}) {
  return (
    <section
      ref={ref}
      className={`rounded-3xl bg-zinc-900/80 shadow-xl shadow-black/30 ring-1 ring-white/10 ${pad ? "p-4 sm:p-5" : ""} ${className}`}
    >
      {children}
    </section>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="w-full rounded-2xl bg-zinc-950/60 px-4 py-3 text-base text-zinc-100 ring-1 ring-white/15 placeholder:text-zinc-500 focus:ring-2 focus:ring-fuchsia-400 focus:outline-none"
    />
  );
}

const AVATAR_COLORS = [
  "bg-fuchsia-500",
  "bg-orange-500",
  "bg-sky-500",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-rose-500",
  "bg-amber-500",
  "bg-teal-500",
];

export function Avatar({ name, size = "size-8" }: { name: string; size?: string }) {
  const hash = Array.from(name).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${size} ${AVATAR_COLORS[hash % AVATAR_COLORS.length]}`}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

// A large icon in a soft green disc, above a page's title.
export function HeroIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div className="mx-auto mb-4 grid size-20 place-items-center rounded-full bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
      <Icon className="size-10" strokeWidth={1.75} />
    </div>
  );
}

export function Title({
  small = false,
  children = "Music guesser",
}: {
  small?: boolean;
  children?: ReactNode;
}) {
  return (
    // The gradient fills only the box; the bottom padding keeps descenders (g, y) inside it so they aren't cut off.
    <h1
      className={`bg-linear-to-r from-fuchsia-400 via-pink-300 to-orange-300 bg-clip-text pb-[0.15em] font-black tracking-tight text-transparent ${small ? "text-xl whitespace-nowrap sm:text-2xl" : "text-4xl"}`}
    >
      {children}
    </h1>
  );
}

export function ErrorBox({ message }: { message: ReactNode }) {
  return (
    <p
      role="alert"
      className="mt-3 rounded-2xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300 ring-1 ring-rose-500/30"
    >
      {message}
    </p>
  );
}

// Each accent's classes as full literals, so Tailwind finds them.
const TONES = {
  emerald: { tile: "bg-emerald-400/15 text-emerald-300", label: "text-emerald-300" },
  fuchsia: { tile: "bg-fuchsia-400/15 text-fuchsia-300", label: "text-fuchsia-300" },
};
type Tone = keyof typeof TONES;

// A small rounded tile holding an icon, beside a heading or a row's text.
export function IconTile({ tone = "emerald", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${TONES[tone].tile}`}>
      {children}
    </span>
  );
}

const TONE_STRIPE = { emerald: "border-emerald-400/60", fuchsia: "border-fuchsia-400/60" };

// An info card that folds to one row, styled like the speaker row: icon, label, name and a one-line summary.
// Whether it's open is remembered in this browser, so someone who likes the details keeps them open song to song.
export function FoldCard({
  id,
  icon: Icon,
  label,
  title,
  summary,
  tone,
  children,
}: {
  id: string;
  icon: LucideIcon;
  label: string;
  title: string;
  summary?: string;
  tone: Tone;
  children: ReactNode;
}) {
  const [open, setOpen] = useStoredState(`fold:${id}`, false);
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className={`group rounded-2xl border-l-2 bg-white/5 text-sm ring-1 ring-white/10 ${TONE_STRIPE[tone]}`}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-3 transition hover:bg-white/5 [&::-webkit-details-marker]:hidden">
        <IconTile tone={tone}>
          <Icon className="size-5" />
        </IconTile>
        <span className="min-w-0 flex-1">
          <span
            className={`block text-[11px] font-semibold tracking-wider uppercase ${TONES[tone].label}`}
          >
            {label}
          </span>
          <span className="block truncate text-base font-semibold text-zinc-100">{title}</span>
          {summary && <span className="line-clamp-2 block text-zinc-400">{summary}</span>}
        </span>
        <ChevronDown className="size-4 shrink-0 text-zinc-400 transition group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-3 px-4 pt-2 pb-4">{children}</div>
    </details>
  );
}

// Long text (a bio, a song's story) capped at a few lines until asked for in full.
export function LongText({ text }: { text: string }) {
  const [full, setFull] = useState(false);
  const long = text.length > 400;
  return (
    <div>
      <p
        className={`leading-relaxed whitespace-pre-line text-zinc-400 ${long && !full ? "line-clamp-5" : ""}`}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setFull(!full)}
          className="mt-1 text-sm font-semibold text-zinc-300 hover:text-white"
        >
          {full ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}
