import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { Annotation, ArtistInfo, LyricsData } from '../api'
import { BRAND_ICONS } from './brandIcons'
import { Card } from './ui'

// Highlight a line slightly early: the eye reads ahead of the voice.
const LEAD_MS = 300
// After a manual scroll, leave the page alone this long before following the song again.
const USER_SCROLL_PAUSE_MS = 5000

function currentLine(data: LyricsData, positionMs: number): number {
  if (!data.synced) return -1
  let current = -1
  data.lines.forEach((line, i) => {
    if (line.t_ms !== null && line.t_ms <= positionMs + LEAD_MS) current = i
  })
  return current
}

type Source = 'genius' | 'musicbrainz' | 'lrclib' | 'youtube'
const PILL =
  'inline-flex w-fit items-center gap-2 rounded-full bg-white/5 py-1 pr-3 pl-1 text-xs font-medium text-zinc-200 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white'

function BrandMark({ source }: { source: Source }) {
  const icon = BRAND_ICONS[source]
  // The mark on a tile of the brand's colour, like the apps' own icons: readable on the dark theme.
  return (
  <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full ring-1 ring-white/20" style={{ background: icon.color }}>
    {icon.path ? (
      <svg viewBox="0 0 24 24" className="size-3" fill={icon.ink}>
        <path d={icon.path} />
      </svg>
    ) : (
      <svg viewBox="0 0 24 24" className="size-4" fill={icon.ink} fontSize="9" fontWeight="800" textAnchor="middle" fontFamily="system-ui, sans-serif">
        {icon.text?.map((t, i) => (
          <text key={t} x="12" y={11 + i * 8}>
            {t}
          </text>
        ))}
      </svg>
    )}
  </span>
  )
}

function SourceLink({ href, source, label }: { href: string; source: Source; label?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={PILL}>
      <BrandMark source={source} />
      <span>{label ?? `On ${BRAND_ICONS[source].name}`}</span>
    </a>
  )
}

// Shown ready but not playing; if started it's muted, since Spotify is already playing the sound.
function Video({ id }: { id: string }) {
  return (
    <iframe
      title="Music video"
      src={`https://www.youtube-nocookie.com/embed/${id}?mute=1&playsinline=1`}
      allow="encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      loading="lazy"
      className="aspect-video w-full rounded-2xl bg-black"
    />
  )
}

function Notes({ notes, empty }: { notes: Annotation[]; empty: string }) {
  if (notes.length === 0) return <p className="text-sm text-zinc-500">{empty}</p>
  return (
    <div className="flex flex-col gap-3">
      {notes.map((n) => (
        <div key={`${n.id}-${n.start}`} className="flex flex-col gap-1">
          <p className="text-sm leading-relaxed whitespace-pre-line text-zinc-200">{n.text}</p>
          {n.url && <SourceLink href={n.url} source="genius" />}
        </div>
      ))}
    </div>
  )
}

const SHOWN_RELATED = 3

function Related({ songs }: { songs: LyricsData['relations'][number]['songs'] }) {
  const [all, setAll] = useState(false)
  const shown = all ? songs : songs.slice(0, SHOWN_RELATED)
  return (
    <>
      {shown.map((s, i) => (
        <span key={`${i}-${s.title}`}>
          {i > 0 && ', '}
          {s.url ? (
            <a href={s.url} target="_blank" rel="noreferrer" className="underline decoration-zinc-600 underline-offset-2 hover:text-white">
              {s.title}
            </a>
          ) : (
            s.title
          )}
        </span>
      ))}
      {!all && songs.length > SHOWN_RELATED && (
        <button type="button" onClick={() => setAll(true)} className="ml-1 text-zinc-500 underline">
          +{songs.length - SHOWN_RELATED} more
        </button>
      )}
    </>
  )
}

type Row = { label: string; value: ReactNode }

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-1.5">
      {rows.map((r, i) => (
        <div key={`${i}-${r.label}`} className="contents">
          <dt className="text-zinc-500">{r.label}</dt>
          <dd className="text-zinc-200">{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

// Always shown; the rest of the credits (players, engineers) fold away so a big studio song doesn't fill the page.
const MAIN_CREDITS = ['Written by', 'Produced by']

// Credits, samples and covers, and the Genius description: what's behind the song.
function About({ data }: { data: LyricsData }) {
  const credit = (c: LyricsData['credits'][number]) => ({ label: c.label, value: <>{c.names.join(', ')}</> })
  const rows = [
    ...data.credits.filter((c) => MAIN_CREDITS.includes(c.label)).map(credit),
    ...(data.released?.date ? [{ label: 'First released', value: <>{data.released.date}</> }] : []),
    ...data.relations.map((r) => ({ label: r.type, value: <Related songs={r.songs} /> })),
  ]
  const more = data.credits.filter((c) => !MAIN_CREDITS.includes(c.label)).map(credit)
  if (rows.length === 0 && more.length === 0 && !data.description) return null
  return (
    <section aria-label="About the song" className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4 text-sm ring-1 ring-white/10">
      {rows.length > 0 && <Rows rows={rows} />}
      {more.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-zinc-300">All credits ({more.length} more)</summary>
          <div className="mt-2">
            <Rows rows={more} />
          </div>
        </details>
      )}
      {data.description && (
        <details>
          <summary className="cursor-pointer font-semibold text-zinc-300">About the song</summary>
          <p className="mt-2 leading-relaxed whitespace-pre-line text-zinc-400">{data.description}</p>
        </details>
      )}
    </section>
  )
}

const year = (date: string | null | undefined) => date?.slice(0, 4) ?? null

// "Group · London, United Kingdom · 1997–now", or "Person · Compton, United States · born 1987".
function artistFacts(a: ArtistInfo): string[] {
  const place = [...new Set([a.begin_area, a.area].filter(Boolean))].join(', ')
  const [begin, end] = [year(a.begin), year(a.end)]
  const years =
    a.type === 'Person'
      ? begin && (a.ended ? `${begin}–${end ?? '?'}` : `born ${begin}`)
      : begin && `${begin}–${a.ended ? (end ?? 'ended') : 'now'}`
  return [a.type, place, years].filter((x): x is string => !!x)
}

function AboutArtist({ artist: a }: { artist: ArtistInfo }) {
  const facts = artistFacts(a)
  const unique = (ended: boolean) => [...new Set((a.members ?? []).filter((m) => m.ended === ended).map((m) => m.name))]
  // Someone who left and rejoined counts as current.
  const current = unique(false)
  const past = unique(true).filter((n) => !current.includes(n))
  if (facts.length === 0 && !a.bio && current.length + past.length === 0) return null
  return (
    <section aria-label={`About ${a.name}`} className="flex flex-col gap-2 rounded-2xl bg-white/5 p-4 text-sm ring-1 ring-white/10">
      <h2 className="font-semibold text-zinc-200">{a.name}</h2>
      {facts.length > 0 && <p className="text-zinc-400">{facts.join(' · ')}</p>}
      {(current.length > 0 || past.length > 0) && (
        <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-1.5">
          {current.length > 0 && (
            <div className="contents">
              <dt className="text-zinc-500">Members</dt>
              <dd className="text-zinc-200">{current.join(', ')}</dd>
            </div>
          )}
          {past.length > 0 && (
            <div className="contents">
              <dt className="text-zinc-500">Past members</dt>
              <dd className="text-zinc-200">{past.join(', ')}</dd>
            </div>
          )}
        </dl>
      )}
      {a.bio && (
        <details>
          <summary className="cursor-pointer font-semibold text-zinc-300">Bio</summary>
          <p className="mt-2 leading-relaxed whitespace-pre-line text-zinc-400">{a.bio}</p>
        </details>
      )}
      {(a.genius_artist_url || a.musicbrainz_url) && (
        <div className="flex flex-wrap gap-4">
          {a.genius_artist_url && <SourceLink href={a.genius_artist_url} source="genius" />}
          {a.musicbrainz_url && <SourceLink href={a.musicbrainz_url} source="musicbrainz" />}
        </div>
      )}
    </section>
  )
}

export function Lyrics({
  data,
  artist,
  positionMs,
  onSeek,
}: {
  data: LyricsData
  artist: ArtistInfo | null
  positionMs: number
  onSeek: (ms: number) => void
}) {
  const [pinned, setPinned] = useState<number | null>(null)
  const lineRefs = useRef<(HTMLElement | null)[]>([])
  const lastUserScroll = useRef(0)
  const current = currentLine(data, positionMs)

  const notesByLine = useMemo(() => {
    const map = new Map<number, Annotation[]>()
    for (const a of data.annotations)
      for (let i = a.start; i <= a.end; i++) map.set(i, [...(map.get(i) ?? []), a])
    return map
  }, [data])

  useEffect(() => {
    const mark = () => (lastUserScroll.current = Date.now())
    window.addEventListener('wheel', mark, { passive: true })
    window.addEventListener('touchmove', mark, { passive: true })
    return () => {
      window.removeEventListener('wheel', mark)
      window.removeEventListener('touchmove', mark)
    }
  }, [])

  useEffect(() => {
    if (current < 0 || Date.now() - lastUserScroll.current < USER_SCROLL_PAUSE_MS) return
    lineRefs.current[current]?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [current])

  const focus = pinned ?? current
  const focusNotes = useMemo(() => (focus >= 0 ? (notesByLine.get(focus) ?? []) : []), [focus, notesByLine])
  // Keep the last explanation up between annotated lines instead of blanking the panel every line.
  // The parent keys this component by track, so a new song starts empty.
  const [lastNotes, setLastNotes] = useState<Annotation[]>([])
  if (focusNotes.length > 0 && focusNotes !== lastNotes) setLastNotes(focusNotes)
  const panelNotes = pinned !== null || focusNotes.length > 0 ? focusNotes : lastNotes
  const hasNotes = data.annotations.length > 0

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
      <Card className="flex flex-col gap-4">
        <About data={data} />
        {artist && <AboutArtist artist={artist} />}

        {data.lines.length === 0 ? (
          <p className="text-zinc-400">No lyrics found for this song.</p>
        ) : (
          <div className="lyrics flex flex-col gap-1">
            {!data.synced && <p className="mb-2 text-xs text-zinc-500">These lyrics aren’t synced to the song.</p>}
            {data.lines.map((line, i) => {
              const notes = notesByLine.get(i)
              const tone =
                i === current
                  ? 'text-white font-semibold'
                  : current >= 0 && i < current
                    ? 'text-zinc-500'
                    : 'text-zinc-300'
              const text = line.text || '♪'
              return (
                <div key={i} ref={(el) => void (lineRefs.current[i] = el)}>
                  {notes || line.t_ms !== null ? (
                    // Tapping a synced line jumps the song there; an underlined line also pins its explanation.
                    <button
                      type="button"
                      aria-expanded={notes ? pinned === i : undefined}
                      onClick={() => {
                        if (line.t_ms !== null) onSeek(line.t_ms)
                        setPinned(notes && pinned !== i ? i : null)
                      }}
                      className={`text-left text-lg leading-snug transition hover:text-white ${tone} ${notes ? 'underline decoration-fuchsia-400/60 decoration-dotted underline-offset-4' : ''} ${pinned === i ? 'rounded bg-fuchsia-400/10' : ''}`}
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
              )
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

        {data.youtube_id && <Video id={data.youtube_id} />}

        {(data.genius_url || data.lrclib_url || data.youtube_id) && (
          <div className="flex flex-wrap gap-4">
            {data.genius_url && <SourceLink href={data.genius_url} source="genius" label="This song on Genius" />}
            {data.lrclib_url && <SourceLink href={data.lrclib_url} source="lrclib" label="Lyrics on LRCLIB" />}
            {data.youtube_id && <SourceLink href={`https://www.youtube.com/watch?v=${data.youtube_id}`} source="youtube" label="Video on YouTube" />}
          </div>
        )}
      </Card>

      <Card className="sticky top-52 hidden max-h-[calc(100dvh-14rem)] flex-col gap-3 overflow-y-auto lg:flex">
        <h2 className="text-sm font-semibold text-zinc-400">What it means</h2>
        <Notes
          notes={panelNotes}
          empty={
            hasNotes
              ? 'Underlined lines have a Genius explanation. It shows here when the line plays, or tap one. Tapping any line jumps the song there.'
              : 'No Genius explanations for this song.'
          }
        />
      </Card>
    </div>
  )
}
