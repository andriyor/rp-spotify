import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { Annotation, LyricsData } from "../../entities/song/model";
import { TextQuote } from "lucide-react";
import { SourceLink } from "../../shared/ui/SourceLink";
import { Card } from "../../shared/ui/ui";

// Highlight a line slightly early: the eye reads ahead of the voice.
const LEAD_MS = 300;
// After a manual scroll, leave the page alone this long before following the song again.
const USER_SCROLL_PAUSE_MS = 5000;

function currentLine(data: LyricsData, positionMs: number): number {
  if (!data.synced) {
    return -1;
  }
  let current = -1;
  data.lines.forEach((line, i) => {
    if (line.t_ms !== null && line.t_ms <= positionMs + LEAD_MS) {
      current = i;
    }
  });
  return current;
}

function Notes({ notes, empty }: { notes: Array<Annotation>; empty: string }) {
  if (notes.length === 0) {
    return <p className="text-sm text-zinc-500">{empty}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {notes.map((n) => (
        <div key={`${n.id}-${n.start}`} className="flex flex-col gap-1">
          <p className="text-sm leading-relaxed whitespace-pre-line text-zinc-200">{n.text}</p>
          {n.url && <SourceLink href={n.url} source="genius" />}
        </div>
      ))}
    </div>
  );
}

export function Lyrics({
  data,
  positionMs,
  onSeek,
  byWord = true,
  controls,
  after,
}: {
  data: LyricsData;
  positionMs: number;
  onSeek: (ms: number) => void;
  // Light the current line word by word where it has word times; false lights it whole.
  byWord?: boolean;
  // In the card's header, beside its name: how the lines light up and their timing.
  controls?: ReactNode;
  // Under the card: the video and source links.
  after?: ReactNode;
}) {
  const [pinned, setPinned] = useState<number | null>(null);
  const lineRefs = useRef<Array<HTMLElement | null>>([]);
  const lastUserScroll = useRef(0);
  const current = currentLine(data, positionMs);

  const notesByLine = useMemo(() => {
    const map = new Map<number, Array<Annotation>>();
    for (const a of data.annotations) {
      for (let i = a.start; i <= a.end; i++) {
        map.set(i, [...(map.get(i) ?? []), a]);
      }
    }
    return map;
  }, [data]);

  useEffect(() => {
    const mark = () => (lastUserScroll.current = Date.now());
    window.addEventListener("wheel", mark, { passive: true });
    window.addEventListener("touchmove", mark, { passive: true });
    return () => {
      window.removeEventListener("wheel", mark);
      window.removeEventListener("touchmove", mark);
    };
  }, []);

  useEffect(() => {
    if (current < 0 || Date.now() - lastUserScroll.current < USER_SCROLL_PAUSE_MS) {
      return;
    }
    lineRefs.current[current]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [current]);

  const focus = pinned ?? current;
  const focusNotes = useMemo(
    () => (focus >= 0 ? (notesByLine.get(focus) ?? []) : []),
    [focus, notesByLine],
  );
  // Keep the last explanation up between annotated lines instead of blanking the panel every line.
  // The parent keys this component by track, so a new song starts empty.
  const [lastNotes, setLastNotes] = useState<Array<Annotation>>([]);
  if (focusNotes.length > 0 && focusNotes !== lastNotes) {
    setLastNotes(focusNotes);
  }
  const panelNotes = pinned !== null || focusNotes.length > 0 ? focusNotes : lastNotes;
  const hasNotes = data.annotations.length > 0;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
      {/* min-w-0: a grid item otherwise grows to its widest line and runs off a phone. */}
      <div className="flex min-w-0 flex-col gap-4">
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-400">
              <TextQuote className="size-4" />
              Lyrics
            </h2>
            {controls}
          </div>

          {data.lines.length === 0 ? (
            <p className="text-zinc-400">No lyrics found for this song.</p>
          ) : (
            <div className="lyrics flex flex-col gap-1">
              {!data.synced && (
                <p className="mb-2 text-xs text-zinc-500">
                  These lyrics aren’t synced to the song.
                </p>
              )}
              {data.lines.map((line, i) => {
                const notes = notesByLine.get(i);
                const tone =
                  i === current
                    ? "text-white font-semibold"
                    : current >= 0 && i < current
                      ? "text-zinc-500"
                      : "text-zinc-300";
                // The line being sung lights up word by word when LRCLIB has word times.
                const text =
                  i === current && byWord && line.words?.length
                    ? line.words.map((w, j) => (
                        <span
                          key={j}
                          className={`transition-colors duration-150 ${w.t_ms <= positionMs ? "text-white" : "text-zinc-500"}`}
                        >
                          {w.text}
                        </span>
                      ))
                    : line.text || "♪";
                return (
                  <div key={i} ref={(el) => void (lineRefs.current[i] = el)}>
                    {notes || line.t_ms !== null ? (
                      // Tapping a synced line jumps the song there; an underlined line also pins its explanation.
                      <button
                        type="button"
                        aria-expanded={notes ? pinned === i : undefined}
                        onClick={() => {
                          if (line.t_ms !== null) {
                            onSeek(line.t_ms);
                          }
                          setPinned(notes && pinned !== i ? i : null);
                        }}
                        className={`text-left text-lg leading-snug transition hover:text-white ${tone} ${notes ? "underline decoration-fuchsia-400/60 decoration-dotted underline-offset-4" : ""} ${pinned === i ? "rounded bg-fuchsia-400/10" : ""}`}
                      >
                        {text}
                      </button>
                    ) : (
                      <p className={`text-lg leading-snug transition ${tone}`}>{text}</p>
                    )}
                    {pinned === i && notes && (
                      <div className="my-2 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10 lg:hidden">
                        <Notes notes={notes} empty="" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {data.other_notes.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-zinc-400">
                More notes ({data.other_notes.length}) that didn’t match a line
              </summary>
              <div className="mt-2 flex flex-col gap-3">
                {data.other_notes.map((n) => (
                  <div key={n.id}>
                    <p className="text-zinc-300 italic">“{n.fragment}”</p>
                    <p className="leading-relaxed whitespace-pre-line text-zinc-400">{n.text}</p>
                  </div>
                ))}
              </div>
            </details>
          )}
        </Card>
        {after}
      </div>

      <Card className="sticky top-52 hidden max-h-[calc(100dvh-14rem)] flex-col gap-3 overflow-y-auto lg:flex">
        <h2 className="text-sm font-semibold text-zinc-400">What it means</h2>
        <Notes
          notes={panelNotes}
          empty={
            hasNotes
              ? "Underlined lines have a Genius explanation. It shows here when the line plays, or tap one. Tapping any line jumps the song there."
              : "No Genius explanations for this song."
          }
        />
      </Card>
    </div>
  );
}
