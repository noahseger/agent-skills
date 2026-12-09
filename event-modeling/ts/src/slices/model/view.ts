// The model view: one state view over every recorded event. It is what the canvas draws (lanes,
// chapters, the slices in them, the story) and what the rules that need more than one call read.
import {
  type ActorData,
  type Assembled,
  type ChapterData,
  type Declaration,
  type DeclData,
  heading,
  type Located,
  recorded,
  type SliceData,
  type StreamData,
  slug,
  unique,
} from "../../types.ts"
import type { Declared, SliceWritten } from "../events.ts"

export type ModelView = Omit<Assembled, "model" | "messages" | "errors"> & {
  /** The slices drawn, in the order written. */
  drafts: SliceData[]
  /** The same, chapters in order, then those in none. */
  slices: Located[]
  declared: Declaration[]
  /** The events whose stream's name another declaration took: declared twice says so. */
  clashed: Set<DeclData>
  /** The events of a system we do not own: those whose Declared names one. */
  external: Set<DeclData>
}

export function modelView(found: Declared[], written: SliceWritten[]): ModelView {
  const { streams, chapters, externals, declared, clashed, external } = named(found)
  const { drafts, lines } = drawn(written, firstSystem(declared))
  const unchaptered: SliceData[] = []
  for (const s of drafts) {
    const chapter = chapters.find((c) => c.name === chapterOf(s))
    if (chapter) chapter.slices.push(s)
    else unchaptered.push(s)
  }
  const slices = [
    ...chapters.flatMap((chapter) => locate(chapter.name, chapter.slices, lines)),
    ...locate(undefined, unchaptered, lines),
  ]
  const loose = looseOf(drafts, declared, external)
  const story = storyOf(chapters, unchaptered, loose, declared)
  return {
    streams,
    chapters,
    externals,
    loose,
    unchaptered,
    story,
    drafts,
    slices,
    declared,
    clashed,
    external,
  }
}

/**
 * A stream, a system and a chapter are one by name, however often declared. Chapters come in the
 * order of their numbers, a chapter with none being 0, and chapters of one number in the order
 * declared. An event is in one lane, so not in both.
 */
function named(found: Declared[]) {
  const lanes: StreamData[] = []
  const headings: ChapterData[] = []
  const externals: string[] = []
  const declared: Declaration[] = []
  for (const { name, data } of found) {
    if (data.kind === "stream") lanes.push(data)
    else if (data.kind === "chapter") headings.push(data)
    else if (data.kind === "external") externals.push(name)
    else if (data.kind !== "model") declared.push(data)
  }
  const streams = new Map<string, DeclData[]>(
    lanes.sort((a, b) => a.order - b.order).map((l) => [l.name ?? "", []]),
  )
  const clashed = new Set<DeclData>()
  const external = new Set<DeclData>()
  for (const { data, stream, system } of found) {
    if (system) external.add(data as DeclData)
    if (data.kind !== "event" || !stream) continue
    if (stream.kind !== "stream") clashed.add(data)
    else if (!system) streams.get(stream.name ?? "")?.push(data)
  }
  const chapters: Assembled["chapters"] = []
  // Removing a chapter's number keeps it ahead of the numbered ones instead of sending it last.
  const place = ({ number }: ChapterData) => number ?? 0
  for (const { name = "", notes } of headings.sort(
    (a, b) => place(a) - place(b) || a.order - b.order,
  ))
    chapters.push({ name, ...(notes !== undefined && { notes }), slices: [] })
  return { streams, chapters, externals, declared, clashed, external }
}

/**
 * The slices drawn: a view is built by one slice, so a later slice of it is left out. Each takes
 * its heading as a slug for its id, numbered from the second slice with that heading. An automation
 * that names no machine of ours, or a state view no one sees, is run by `system`, or else by System.
 */
function drawn(written: SliceWritten[], system: ActorData | undefined) {
  const taken = new Set<string>()
  const built = new Set<DeclData>()
  const lines = new Map<SliceData, string>()
  const drafts = written.flatMap(({ slice: s, line }) => {
    if (s.view && built.has(s.view)) return []
    if (s.view) built.add(s.view)
    const id = unique(slug(heading(s) ?? "slice"), taken)
    const run = system && !s.system && (s.trigger || s.polls || (s.view && s.actors.length === 0))
    const slice = { ...s, id, ...(run && { system }) }
    if (line) lines.set(slice, line)
    return [slice]
  })
  return { drafts, lines }
}

/** The machine of ours declared first, if any. */
function firstSystem(declared: Declaration[]): ActorData | undefined {
  const systems = declared.flatMap((d) => (d.kind === "actor" && d.icon === "system" ? [d] : []))
  return systems.sort((a, b) => a.order - b.order)[0]
}

/** The name of the chapter a slice joined, if it joined one; of several, the first. */
function chapterOf(slice: SliceData): string | undefined {
  return slice.chapters.map((c) => c.name).find((n) => n !== undefined)
}

/** `chapter` is undefined for the slices in none. */
function locate(
  chapter: string | undefined,
  slices: SliceData[],
  lines: Map<SliceData, string>,
): Located[] {
  return slices.map((slice, i) => {
    const named = heading(slice)
    if (named !== undefined) slice.name = named
    const name = slice.name ?? `slice ${i + 1}`
    const line = lines.get(slice)
    return {
      slice,
      where: chapter === undefined ? name : `${chapter} › ${name}`,
      ...(line && { line }),
    }
  })
}

/** Everything a slice's steps name, with what it is. */
function used(slice: SliceData): [string, { name?: string }][] {
  const out: [string, { name?: string }][] = []
  for (const a of [...slice.actors, ...(slice.system ? [slice.system] : [])]) out.push(["actor", a])
  if (slice.screen) out.push(["screen", slice.screen])
  if (slice.service) out.push(["service", slice.service.service])
  if (slice.command) out.push(["command", slice.command.decl])
  for (const e of [...slice.events.map((f) => f.decl), ...(slice.trigger ? [slice.trigger] : [])])
    out.push(["event", e])
  for (const r of [...slice.reads.map((q) => q.decl), slice.polls, slice.view])
    if (r) out.push(["view", r])
  return out
}

/**
 * Declarations no slice draws, in the order declared. An event is drawn by the slice that records
 * it, or translates it from outside; anything else by a slice that names it.
 */
function looseOf(
  slices: SliceData[],
  declared: Declaration[],
  external: Set<DeclData>,
): Declaration[] {
  const drawn = new Set<object>()
  for (const slice of slices) {
    for (const [kind, d] of used(slice)) if (kind !== "event") drawn.add(d)
    for (const e of recorded(slice)) drawn.add(e)
    if (slice.trigger && external.has(slice.trigger)) drawn.add(slice.trigger)
  }
  return declared.filter((d) => !drawn.has(d))
}

/**
 * Every column, in story order. Chapters, in order, hold their slices in the order written. What is
 * in no chapter sits where it is declared, after the chapter of the slice declared before it: a
 * declaration in no slice, or a slice, by the first of its own elements, its view, its command or an
 * event it records, not what starts it or what it reads, which other slices place.
 */
function storyOf(
  chapters: Assembled["chapters"],
  unchaptered: SliceData[],
  loose: Declaration[],
  declared: Declaration[],
): Assembled["story"] {
  const at = (d: Declaration | undefined) => (d ? declared.indexOf(d) : -1)
  const first = (slice: SliceData) =>
    Math.min(...[slice.view, slice.command?.decl, ...recorded(slice)].map(at).filter((i) => i >= 0))
  const columns = [
    ...chapters.flatMap((c, rank) =>
      c.slices.map((column, written) => ({ column, rank, written, at: first(column) })),
    ),
    ...unchaptered.map((column) => ({ column, rank: undefined, written: 0, at: first(column) })),
    ...loose.flatMap((column) =>
      column.kind === "event" || column.kind === "command" || column.kind === "view"
        ? [{ column, rank: undefined, written: 0, at: at(column) }]
        : [],
    ),
  ].sort((a, b) => a.at - b.at)
  let follows = -1
  const placed = columns.map(({ column, rank, written }, i) => {
    if (rank !== undefined) follows = rank
    return rank === undefined
      ? { column, chapter: follows, after: 1, order: i }
      : { column, chapter: rank, after: 0, order: written }
  })
  placed.sort((a, b) => a.chapter - b.chapter || a.after - b.after || a.order - b.order)
  return placed.map((p) => p.column)
}
