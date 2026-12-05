import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref } from "react";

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
    <h1
      className={`bg-linear-to-r from-fuchsia-400 via-pink-300 to-orange-300 bg-clip-text font-black tracking-tight text-transparent ${small ? "text-xl whitespace-nowrap sm:text-2xl" : "text-4xl"}`}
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

// The top of an info card: what it's about (a small label with an icon) and its name.
export function InfoHeading({
  icon: Icon,
  label,
  title,
  subtitle,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  title: string;
  subtitle?: string;
  tone: Tone;
}) {
  return (
    <div className="flex items-center gap-3">
      <IconTile tone={tone}>
        <Icon className="size-5" />
      </IconTile>
      <div className="min-w-0">
        <p className={`text-[11px] font-semibold tracking-wider uppercase ${TONES[tone].label}`}>
          {label}
        </p>
        <h2 className="truncate text-base font-semibold text-zinc-100">{title}</h2>
        {subtitle && <p className="text-zinc-400">{subtitle}</p>}
      </div>
    </div>
  );
}
