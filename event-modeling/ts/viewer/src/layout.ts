// Lays out the eventmodeling.org canvas from the board `read.ts` makes. Pure, so it
// is tested without a browser: text is measured by the function it is given.

import type { SliceType } from "../../src/spec.ts"
import {
  inputNames,
  type Message,
  type Note,
  type NoteKind,
  type Source,
  words,
} from "../../src/types.ts"
import type { Board, BoardSlice } from "./board.ts"

/** Where a mapped field got its value, as the detail panes show it. */
export function source(s: Source): string {
  if ("from" in s) return `← ${s.from}`
  if ("generate" in s) {
    const inputs = inputNames(s)
    return inputs.length > 0 ? `generated from ${inputs.join(", ")}` : "generated"
  }
  return `= ${JSON.stringify(s.value)}`
}

export type Kind = "ui" | "external" | "command" | "event" | "readModel" | "automation"
export type Pt = [number, number]
/**
 * The fonts text is fitted in, each a `--font-*` token in `tokens.css`; a tag is set in capitals,
 * tracked by `--tracking`.
 */
export type Font =
  | "title"
  | "summary"
  | "summary-small"
  | "table"
  | "note"
  | "lane"
  | "tag"
  | "chapter"
  | "slice"
  | "field"
  | "key"
  | "input"
  | "button"
/** How wide `text` is drawn in `font`, in px. */
export type Measure = (text: string, font: Font) => number
/** What a slice, a card or the model is marked with: its strongest message. */
export type Mark = Message["kind"]

/** Each kind as the reader calls it. */
export const KIND: Record<Kind, string> = {
  ui: "screen",
  external: "external event",
  command: "command",
  event: "event",
  readModel: "view",
  automation: "processor",
}

const PATTERN: Record<SliceType, string> = {
  STATE_CHANGE: "state change",
  STATE_VIEW: "state view",
  AUTOMATION: "automation",
  TRANSLATION: "translation",
}

/** Keep an element's role distinct from the pattern of its enclosing slice. */
export function inspectorLabel(
  kind: Kind | "slice" | "chapter" | "model",
  sliceType?: SliceType,
): string {
  if (kind === "slice")
    return sliceType && Object.hasOwn(PATTERN, sliceType) ? PATTERN[sliceType] : "slice"
  return kind === "model" || kind === "chapter" ? kind : KIND[kind]
}

export interface Box {
  id: string
  kind: Kind
  /** The declaration's name; a ui card is named by its service method. */
  name: string
  /** The name as words, `[]` after a list's, in the lines that fit the card. */
  title: string[]
  fields: string[]
  keys: string[]
  /** A list view, titled with `[]`. */
  list?: true
  /** How tall the summary can grow while keeping its center and clearing adjacent arrows. */
  summaryHeight?: number
  /** Largest group of exits sharing a vertical side. */
  sidePorts?: number
  /** Name only: a reference to a view, or a later appearance of an element. */
  compact?: boolean
  /** The first appearance of this element, when this card is a later one. */
  canonical?: string
  /** The element's notes, at the foot of its first card, `y` from the card's top. */
  notes?: Sticky[]
  /** The strongest message about the element in its slice. */
  mark?: Mark
  /** A screen's wireframe: the inputs it collects, the button it presses, a table for each view it shows. */
  form?: string[]
  button?: string
  tables?: Table[]
  column: number
  x: number
  y: number
  w: number
  h: number
}

export interface Link {
  from: string
  to: string
  dashed: boolean
}

/** The same connection, read from either end. */
export const RELATION = {
  trigger: ["Triggers", "Triggered by"],
  poll: ["Polled by", "Polls"],
  issue: ["Issues", "Issued by"],
  query: ["Queried by", "Queries"],
  record: ["Records", "Recorded by"],
  project: ["Updates", "Updated by"],
  display: ["Shown on", "Shows"],
  response: ["Receives", "Received by"],
  keep: ["Supplies data to", "Uses data from"],
} as const

export interface Edge extends Link {
  relation: keyof typeof RELATION
  /** The first horizontal run, numbered from the bottom of its source lane. */
  track?: number
  /** Signed distance from the side center, in units of the current line spacing. */
  sideOffset?: number
  /** The route, corner by corner. */
  points: Pt[]
}

export interface Row {
  tracks?: number
  sidePorts?: number
  id: string
  label: string
  /** What the lane is: Actor, Admin, System for a machine of ours, External, or Stream. */
  sub?: string
  kind: "actor" | "middle" | "stream"
  y: number
  h: number
}

export interface Column {
  index: number
  chapter: number
  slice: BoardSlice
  /** The slice's name, or the name of what it is about. */
  label: string
  /** `label` as words, for the picture. */
  title: string
  /** The kind of its most serious note, which its navigation row shows as the kind's icon. */
  note: NoteKind | undefined
  /** The notes in the rail beside the slice: its own at the top, then each card's level with it. */
  notes?: Sticky[]
  /** The slice's messages: its own, or, for a declaration in no slice, those about it. */
  messages: Message[]
  mark?: Mark
  x: number
  /** Width before the note rail. Compact identifiers stay over the cards. */
  cardsW: number
  w: number
}

export interface Chapter {
  name: string
  /** `name` as words, for the picture. */
  title: string
  x: number
  w: number
  /** The chapter's notes, above its band from its left edge, wrapping within its width. */
  notes?: Sticky[]
}

export interface NoteTarget {
  to: Scope
  /** Position in the inspector, omitted for a badge that groups several notes. */
  index?: number
}

/** A note drawn on the canvas: its kind's icon, then its text, cut to a few lines that fit. */
export interface Sticky extends NoteTarget {
  index: number
  kind: NoteKind
  /** What the note is about, as words: where it stands says so, and its tooltip names it. */
  subject: string
  text: string
  lines: string[]
  x: number
  y: number
  h: number
}

export interface SpecCard {
  kind: Kind | "error" | "description"
  name: string
  /** One `field = value` per line. */
  lines: string[]
}

/** Screen methods can share a name with the command they issue. */
export const matchesSpecCard = (box: Box, card: SpecCard) =>
  box.name === card.name && box.kind === card.kind

export interface SpecStep {
  word: "given" | "when" | "then"
  cards: SpecCard[]
}

/** A specification, drawn as cards in the slice's detail and in the opened slice, not on the canvas. */
export interface Spec {
  column: number
  title: string
  steps: SpecStep[]
}

export interface Layout {
  /** Desired pointer width in pixels and distance between horizontal runs in board units. */
  routeTarget: number
  trackSpacing: number
  width: number
  height: number
  /** Where the slice names go, under the chapter headings. */
  nameY: number
  chapters: Chapter[]
  columns: Column[]
  rows: Row[]
  boxes: Box[]
  edges: Edge[]
  specs: Spec[]
  /** The messages no slice has. */
  model: { messages: Message[]; mark?: Mark }
}

export const CARD_W = 168
export const REF_W = 96
export const LABEL_W = 156
export const LANE_FADE = 16
export const HEADER_H = 56
export const CHAPTER_H = 30
export const BAND_GAP = 12
export const NAME_H = 30
export const CHAPTER_GAP = 24
export const LANE_PAD = 16
export const STACK_GAP = 12
export const SLOT_GAP = 32
export const TITLE_LINE = 17
export const SUMMARY_LINE = 12
export const FIELD_H = 17
// Centre the 8px capitals on each row, using the same baseline as the KEY badge.
export const FIELD_BASELINE = FIELD_H / 2 + 4
export const ARROWHEAD = 10
// Leave one arrowhead of space between tips. Use the same spacing beside slice and lane boundaries.
export const LINE_SPACING = 2 * ARROWHEAD
export const CHANNEL_PAD = 12
const TURN_CLEARANCE = LANE_PAD + CHANNEL_PAD
export const SLICE_INSET = CHANNEL_PAD / 2
export const CORNER = 12
export const FAN = CHANNEL_PAD
const DETOUR = 16
const PAD_X = SLICE_INSET + LINE_SPACING + DETOUR
export const COL_W = CARD_W + 2 * PAD_X
export const INPUT_H = 22
export const BUTTON_H = 28
export const TABLE_H = 52
export const TABLE_PAD = 10
export const CAPTION_H = 14
export const ROW_BUTTON_W = 64
export const STICKY_LINES = 3
export const STICKY_LINE = 14
/** Clear inset for text inside cards. */
export const PAD = 12
export const ICON_SIZE = 16
const ICON_GAP = 6
export const TITLE_X = PAD + ICON_SIZE + ICON_GAP
// Mirror the leading icon's inset. Leave a full icon gap between the title and button.
export const LINK_SIZE = 24
export const LINK_SPACE = (LINK_SIZE + ICON_SIZE) / 2 + ICON_GAP
const COMPACT_H = PAD * 2 + ICON_SIZE
export const SUMMARY_PAD = 4
const SUMMARY = { font: "summary", line: SUMMARY_LINE, pad: SUMMARY_PAD } as const
const SMALL = { font: "summary-small", line: 11, pad: 3 } as const
/** A note's inner padding: lighter than a card's, as the note is. */
export const NOTE_PAD = 8
export const STICKY_GAP = 6
export const NOTE_W = 128
export const NOTE_GAP = 12

export interface Element {
  name: string
  fields: string[]
  keys: string[]
  /** A list view, written `Name[]`. */
  list?: true
}

/** `Name(a, *b)` -> the name, the fields, and the key columns marked `*`; `Name[]` is a list. */
export function parse(element: string): Element {
  const open = element.indexOf("(")
  const written = (open < 0 ? element : element.slice(0, open)).trim()
  const name = written.replace(/\[\]$/, "")
  const list = name !== written ? { list: true as const } : {}
  if (open < 0) return { name, fields: [], keys: [], ...list }
  const raw = element
    .slice(open + 1, element.lastIndexOf(")"))
    .split(",")
    .map((f) => f.trim())
    .filter((f) => f.length > 0)
  return {
    name,
    fields: raw.map((f) => f.replace(/^\*/, "")),
    keys: raw.filter((f) => f.startsWith("*")).map((f) => f.slice(1)),
    ...list,
  }
}

/**
 * `Name(a=1, b=[x, y], c={d: 2})`, `Error: message` or `Described: outcome` -> a name and one line
 * per field.
 */
export function parseClause(clause: string): {
  name: string
  lines: string[]
  error: boolean
  described?: true
} {
  if (clause.startsWith("Error:")) {
    return { name: "Rejected", lines: [clause.slice("Error:".length).trim()], error: true }
  }
  if (clause.startsWith("Described:")) {
    const outcome = clause.slice("Described:".length).trim()
    return { name: "Described", lines: [outcome], error: false, described: true }
  }
  const open = clause.indexOf("(")
  if (open < 0) return { name: clause.trim(), lines: [], error: false }
  return {
    name: clause.slice(0, open).trim(),
    lines: items(clause.slice(open + 1, clause.lastIndexOf(")"))).map((l) => l.replace("=", " = ")),
    error: false,
  }
}

/** `a, [b, c], {d: e}` -> its items: split at the commas outside brackets. */
function items(text: string): string[] {
  const all: string[] = []
  let depth = 0
  let current = ""
  for (const ch of text) {
    if (ch === "[" || ch === "{") depth++
    if (ch === "]" || ch === "}") depth--
    if (ch === "," && depth === 0) {
      all.push(current)
      current = ""
    } else current += ch
  }
  if (current.trim().length > 0) all.push(current)
  return all.map((item) => item.trim())
}

/**
 * A value as the lines a specification shows: a list of records or lists one item per line, so each
 * reads whole; anything else one line.
 */
export function valueLines(value: string): string[] {
  const listed = value.startsWith("[") && value.endsWith("]") ? items(value.slice(1, -1)) : []
  if (listed.length < 2 || !listed.some((item) => /^[[{]/.test(item))) return [value]
  return listed.map(
    (item, i) => `${i === 0 ? "[" : " "}${item}${i < listed.length - 1 ? "," : "]"}`,
  )
}

const UUID = /\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi

/** A value as shown: each UUID in it cut to its first group, which tells one from another. */
export const shortIds = (value: string): string => value.replace(UUID, "$1")

/** Clauses carry display strings. Keep IDs and notation monospaced, including alphabetic IDs. */
export function proseValue(field: string, value: string): boolean {
  if (/(?:^id|Id|ID|_id)$/.test(field) || /^(?:true|false|null)$/.test(value)) return false
  return /^[\p{L}\p{M}][\p{L}\p{M} '’.,!?…]*$/u.test(value)
}

/**
 * Wraps to lines no wider than `room` as `width` measures them, breaking at spaces, and inside a word
 * only when the word alone is wider than a line.
 */
export function wrap(text: string, room: number, width: (s: string) => number): string[] {
  const lines: string[] = []
  let line = ""
  for (const word of text.split(/\s+/).filter((w) => w.length > 0)) {
    let rest = word
    while (rest.length > 0) {
      const joined = line.length > 0 ? `${line} ${rest}` : rest
      if (width(joined) <= room) {
        line = joined
        rest = ""
      } else if (line.length > 0) {
        lines.push(line)
        line = ""
      } else {
        const take = Math.max(1, longest(rest, room, width))
        lines.push(rest.slice(0, take))
        rest = rest.slice(take)
      }
    }
  }
  if (line.length > 0) lines.push(line)
  return lines
}

/** How many of `text`'s first characters fit `room`. */
function longest(text: string, room: number, width: (s: string) => number): number {
  let n = 0
  while (n < text.length && width(text.slice(0, n + 1)) <= room) n++
  return n
}

/**
 * `text` in at most `max` lines no wider than `room`; when it takes more, the last line shown ends in
 * an ellipsis, cut further if it has to be.
 */
export function fitLines(
  text: string,
  room: number,
  max: number,
  width: (s: string) => number,
): string[] {
  const all = wrap(text, room, width)
  if (all.length <= max) return all
  const last = all[max - 1] ?? ""
  return [
    ...all.slice(0, max - 1),
    `${last.slice(
      0,
      longest(last, room, (s) => width(`${s}…`)),
    )}…`,
  ]
}

/**
 * Each kind of note as an icon, so a note says its kind without colour and its subject in words;
 * the most serious first.
 */
export const ICON: Record<NoteKind, string> = {
  critical: "⚠",
  question: "?",
  info: "ⓘ",
}

/** The most serious kind among `notes`, if any. */
export const gravest = (notes: readonly Note[] | undefined): NoteKind | undefined =>
  (Object.keys(ICON) as NoteKind[]).find((kind) => notes?.some((n) => n.kind === kind))

/**
 * Notes on `subject` stacked, each its kind's icon then its text, cut to `STICKY_LINES`
 * lines; the detail shows the whole text.
 */
export function stickies(
  notes: readonly Note[],
  to: Scope,
  subject: string,
  measure: Measure,
): Sticky[] {
  const room = NOTE_W - NOTE_TEXT_X - NOTE_PAD
  const note = (s: string) => measure(s, "note")
  let y = 0
  return notes.map(({ text, kind }, index) => {
    const lines = fitLines(text, room, STICKY_LINES, note)
    const h = lines.length * STICKY_LINE + 2 * NOTE_PAD
    const sticky = { to, index, kind, subject, text, lines, x: 0, y, h }
    y += sticky.h + STICKY_GAP
    return sticky
  })
}

/**
 * As many columns as fit the width, left to right, leaving room for a `+n`; a first column wider than
 * that is narrowed to fit, its name to be cut.
 */
export function fitColumns(
  names: string[],
  width: number,
  measure: Measure,
): { columns: { name: string; x: number; w: number }[]; more: number } {
  const columns: { name: string; x: number; w: number }[] = []
  const table = (s: string) => measure(s, "table")
  let x = 0
  for (let i = 0; i < names.length; i++) {
    const remaining = names.length - i - 1
    const limit = remaining ? width - table(`+${remaining}`) - TABLE_PAD / 2 : width
    const name = names[i] ?? ""
    const w =
      columns.length > 0 ? table(name) + TABLE_PAD : Math.min(table(name) + TABLE_PAD, limit)
    if (x + w > limit) break
    columns.push({ name, x, w })
    x += w
  }
  return { columns, more: names.length - columns.length }
}

export const MARK_R = 6
export const NOTE_TEXT_X = NOTE_PAD + 2 * MARK_R + ICON_GAP

/** Wrap every line between the leading icon and any trailing link or issue badge. */
export function titled(
  el: Pick<Element, "name" | "list">,
  w: number,
  linked: boolean,
  measure: Measure,
  marked = false,
): string[] {
  const room = w - TITLE_X - PAD - (linked ? LINK_SPACE : 0) - (marked ? 2 * MARK_R + ICON_GAP : 0)
  return wrap(`${words(el.name)}${el.list ? "[]" : ""}`, room, (s) => measure(s, "title"))
}

export const FIRST_CARD_LABEL = "Go to first occurrence"

/** Identify the target even when a screen reader lists links outside their cards. */
export const firstCardLabel = (box: Pick<Box, "name" | "kind">) =>
  `${FIRST_CARD_LABEL} of ${words(box.name)} (${KIND[box.kind]})`

/** The card an element is drawn in full on, where a link to it goes. */
export const firstCard = (layout: Pick<Layout, "boxes">, box: Box) =>
  layout.boxes.find((b) => b.kind === box.kind && b.name === box.name && !b.compact)

/** How far a card's title reaches below one line's. */
export const titleDrop = (box: Pick<Box, "title">) => (box.title.length - 1) * TITLE_LINE

/** Where each line a card draws stands, from the card's top, and the height that holds them all. */
export interface Face {
  /** Each field and its baseline. */
  fields: { text: string; y: number }[]
  /** A screen's wireframe: each input and its top, its button's top, and each view's name, inputs and table. */
  inputs: { text: string; y: number }[]
  button?: number
  tables: { top: number; inputs: { text: string; y: number }[]; table: number }[]
  h: number
}

/** A view on a screen: its name, the context a reader asks it with, then its columns and rows. */
export interface Table {
  name: string
  inputs: string[]
  fields: string[]
  /** One for a view with no key column, which has one row; otherwise the table shows two. */
  rows?: 1
  /** The command sent from a row, drawn as a button at the end of each. */
  button?: string
  /** The columns that fit the card, and how many did not. */
  columns: { name: string; x: number; w: number }[]
  more: number
}

/** The renderer and layout share the positions of fields and screen controls beneath the title. */
export function face(
  box: Pick<Box, "kind" | "title" | "fields" | "compact" | "form" | "button" | "tables">,
): Face {
  const header = COMPACT_H + titleDrop(box)
  if (box.compact || (box.kind !== "ui" && box.fields.length === 0)) {
    return { fields: [], inputs: [], tables: [], h: header }
  }
  if (box.kind !== "ui") {
    const at = box.fields.map((text, i) => ({
      text,
      y: header + FIELD_BASELINE + i * FIELD_H,
    }))
    return {
      fields: at,
      inputs: [],
      tables: [],
      // Match the last baseline’s bottom inset to the title icon’s top inset.
      h: (at.at(-1)?.y ?? header) + PAD,
    }
  }
  const form = box.form ?? []
  const inputs = form.map((text, i) => ({ text, y: header - 2 + i * INPUT_H }))
  let y = header + form.length * INPUT_H
  const button = box.button === undefined ? undefined : y
  if (button !== undefined) y += BUTTON_H
  const tables = (box.tables ?? []).map((t) => {
    const top = y
    const asked = t.inputs.map((text, i) => ({ text, y: top + CAPTION_H + i * INPUT_H }))
    const table = top + CAPTION_H + asked.length * INPUT_H
    y = table + TABLE_H
    return { top, inputs: asked, table }
  })
  return {
    fields: [],
    inputs,
    ...(button !== undefined && { button }),
    tables,
    h: y + 6,
  }
}

type Rect = Pick<Box, "x" | "y" | "w" | "h">

// Event routing follows the source card, whether its lane belongs to us or another system.
const isEvent = (box: Box) => box.kind === "event" || box.kind === "external"

/** A route's straight runs, each as its two ends. */
const runs = (points: readonly Pt[]): [Pt, Pt][] =>
  points.slice(1).map((q, i) => [points[i] as Pt, q])

/** Whether two spans of one axis share a stretch longer than a point. */
const shared = (a: number, b: number, c: number, d: number) =>
  Math.min(Math.max(a, b), Math.max(c, d)) > Math.max(Math.min(a, b), Math.min(c, d))

/** Parallel runs that share a span need a full track between their centres. */
const along = ([p, q]: [Pt, Pt], [r, t]: [Pt, Pt], spacing: number) =>
  (p[0] === q[0] &&
    r[0] === t[0] &&
    Math.abs(p[0] - r[0]) < spacing &&
    shared(p[1], q[1], r[1], t[1])) ||
  (p[1] === q[1] &&
    r[1] === t[1] &&
    Math.abs(p[1] - r[1]) < spacing &&
    shared(p[0], q[0], r[0], t[0]))

/**
 * Whether the route runs through any of the cards but its own two ends, or along a stretch of
 * another route, where the two could not be told apart.
 */
export function blocked(
  points: Pt[],
  cards: readonly Rect[],
  ends: readonly Rect[],
  lines: readonly Pt[][],
  spacing = LINE_SPACING,
): boolean {
  const others = lines.flatMap(runs)
  return runs(points).some(
    ([p, q]) =>
      cards.some(
        (c) =>
          !ends.includes(c) &&
          Math.max(p[0], q[0]) > c.x &&
          Math.min(p[0], q[0]) < c.x + c.w &&
          Math.max(p[1], q[1]) > c.y &&
          Math.min(p[1], q[1]) < c.y + c.h,
      ) || others.some((other) => along([p, q], other, spacing)),
  )
}

/** Face the other card directly when no obstacle requires a detour. */
export function direct(
  a: Box,
  b: Box,
  cards: readonly Rect[] = [],
  lines: readonly Pt[][] = [],
  out = 0,
  into = 0,
): Pt[] | undefined {
  const across = b.x >= a.x + a.w || b.x + b.w <= a.x
  const turn = ({ x, y, w, h }: Rect): Rect =>
    across ? { x, y, w, h } : { x: y, y: x, w: h, h: w }
  const flip = ([x, y]: Pt): Pt => (across ? [x, y] : [y, x])
  const [A, B] = [turn(a), turn(b)]
  const dir = B.x > A.x ? 1 : -1
  const sx = dir > 0 ? A.x + A.w : A.x
  const tx = dir > 0 ? B.x : B.x + B.w
  // A slot planned for the bottom edge may be outside the shorter side.
  if (Math.abs(out) + FAN > A.h / 2) out = 0
  if (Math.abs(into) + FAN > B.h / 2) into = 0
  const sy = A.y + A.h / 2 + out
  const ty = B.y + B.h / 2 + into
  for (const mx of [
    (sx + tx) / 2,
    sx + dir * DETOUR,
    tx - dir * DETOUR,
    sx + dir * (Math.abs(out) + FAN),
    tx - dir * (Math.abs(into) + FAN),
  ]) {
    const line: Pt[] =
      sy === ty
        ? [
            [sx, sy],
            [tx, ty],
          ]
        : [
            [sx, sy],
            [mx, sy],
            [mx, ty],
            [tx, ty],
          ]
    const points = line.map(flip)
    if (!blocked(points, cards, [a, b], lines)) return points
  }
  return undefined
}

/** The side of `a` that faces `b`, as `direct` takes it: across when one stands wholly beside the other. */
const facing = (a: Rect, b: Rect) =>
  b.x >= a.x + a.w ? "right" : b.x + b.w <= a.x ? "left" : b.y > a.y ? "bottom" : "top"

/**
 * How far along its target's side an arrow enters: off centre by `FAN`, towards its source, where
 * another arrow leaves that side (a call into the external event whose answer leaves it), else at
 * centre, so the two never meet in one point and read as one line.
 */
export function apart(links: readonly Link[], byId: ReadonlyMap<string, Rect>) {
  const ends = (e: Link) => [byId.get(e.from), byId.get(e.to)] as const
  const leaving = new Set(
    links.flatMap((e) => {
      const [a, b] = ends(e)
      return a && b ? [`${e.from} ${facing(a, b)}`] : []
    }),
  )
  return (e: Link): number => {
    const [a, b] = ends(e)
    if (!a || !b) return 0
    const side = facing(b, a)
    if (!leaving.has(`${e.to} ${side}`)) return 0
    const along =
      side === "left" || side === "right"
        ? a.y + a.h / 2 - (b.y + b.h / 2)
        : a.x + a.w / 2 - (b.x + b.w / 2)
    return along < 0 ? -FAN : FAN
  }
}

/**
 * Round the cards standing between `a` and `b`, one above the other: up their left side, as what
 * comes before enters from the left, and down their right. It stands `DETOUR` off, which clears
 * the arrowhead's base, and further off where another route already runs.
 */
export function around(a: Box, b: Box, cards: readonly Rect[], lines: readonly Pt[][] = []): Pt[] {
  const [top, bottom] = a.y < b.y ? [a, b] : [b, a]
  const between = cards.filter(
    (c) =>
      c.y >= top.y + top.h &&
      c.y + c.h <= bottom.y &&
      c.x < Math.max(a.x + a.w, b.x + b.w) &&
      c.x + c.w > Math.min(a.x, b.x),
  )
  const up = b.y < a.y
  const edge = (c: Rect) => (up ? c.x : c.x + c.w)
  const furthest = (up ? Math.min : Math.max)(...[a, b, ...between].map(edge))
  for (let gap = DETOUR; ; gap += LINE_SPACING) {
    const side = furthest + (up ? -gap : gap)
    const route: Pt[] = [
      [edge(a), a.y + a.h / 2],
      [side, a.y + a.h / 2],
      [side, b.y + b.h / 2],
      [edge(b), b.y + b.h / 2],
    ]
    // Its ends may share a stretch with another arrow of the same card; its long run may not.
    if (!blocked(route.slice(1, 3), [], [], lines)) return route
  }
}

// Each end needs a clear corner. Only the gaps between ports need a full line spacing.
const portSpan = (count: number, spacing: number, inset = FAN) =>
  count ? 2 * inset + (count - 1) * spacing : 0

// Only a crowded card edge can tighten the gap between arrow tips.
const tipSpacing = (span: number, count: number) =>
  (count - 1) * LINE_SPACING > span - 2 * FAN ? CHANNEL_PAD : LINE_SPACING

// Centre the incoming arrows. Slide them only as far as the outgoing arrows need,
// then share the full side at a tighter spacing when it fills up.
function arrowOffsets(span: number, inputs: number, outputs: number) {
  const gaps = inputs + outputs - 1
  const half = span / 2 - FAN
  const step = Math.min(LINE_SPACING, (2 * half) / Math.max(1, gaps))
  const first = Math.min((-((inputs || outputs) - 1) * step) / 2, half - gaps * step)
  return (i: number) => first + i * step
}

// A detour can change which side a line reaches. Space the ends on the actual side,
// sliding the adjacent bend with each tip so the last segment stays perpendicular.
function spaceArrows(edges: Edge[], boxes: Map<string, Box>, cards: Rect[], boundaries: Pt[][]) {
  type End = { edge: Edge; tip: Pt; bend: Pt; incoming: boolean; order: number; original: number }
  const sides = new Map<string, { axis: 0 | 1; center: number; size: number; ends: End[] }>()
  for (const e of edges) {
    for (const incoming of [true, false]) {
      const box = boxes.get(incoming ? e.to : e.from)
      const tip = e.points.at(incoming ? -1 : 0)
      const bend = e.points.at(incoming ? -2 : 1)
      const next = e.points.at(incoming ? -3 : 2)
      if (!box || !tip || !bend) continue
      const axis = tip[0] === bend[0] ? 0 : 1
      const normal = axis === 0 ? 1 : 0
      const size = axis === 0 ? box.w : box.h
      const center = (axis === 0 ? box.x : box.y) + size / 2
      const key = `${box.id} ${axis} ${tip[normal]}`
      const side = sides.get(key) ?? { axis, center, size, ends: [] as End[] }
      // Nearest lines from the left turn first. From the right, reverse that order.
      const order = next
        ? Math.sign(tip[axis] - next[axis]) * Math.abs(tip[normal] - bend[normal])
        : 0
      side.ends.push({ edge: e, tip, bend, incoming, order, original: tip[axis] })
      sides.set(key, side)
    }
  }
  for (const { axis, center, size, ends } of sides.values()) {
    if (ends.length === 1 && ends[0]?.original === center) continue
    const inputs = ends.filter((end) => end.incoming).length
    const offset = arrowOffsets(size, inputs, ends.length - inputs)
    ends.sort(
      (a, b) =>
        Number(b.incoming) - Number(a.incoming) ||
        Number(a.order < 0) - Number(b.order < 0) ||
        a.order - b.order,
    )
    ends.forEach(({ tip, bend, order }, i) => {
      // A straight connection has no bend to move.
      if (order !== 0) tip[axis] = bend[axis] = center + offset(i)
    })
    // Clearance takes priority over symmetry. Revert the whole side if one line is blocked.
    const other = boundaries.concat(
      edges.filter((e) => !ends.some((end) => end.edge === e)).map((e) => e.points),
    )
    const siblings: Pt[][] = []
    const spacing = tipSpacing(size, ends.length)
    for (const { edge } of ends) {
      if (
        blocked(edge.points, cards, [], other) ||
        blocked(edge.points, [], [], siblings, spacing)
      ) {
        for (const { tip, bend, original, order } of ends) {
          if (order !== 0) tip[axis] = bend[axis] = original
        }
        break
      }
      siblings.push(edge.points)
    }
  }
}

/** Only the visible shaft stops short. Routing and pointer targets keep the full path. */
export function polyline(points: Pt[], endInset = 0): string {
  const [first, ...rest] = points
  if (!first) return ""
  const last = rest.length - 1
  const tip = rest[last]
  if (tip && endInset) {
    const turn = rest[last - 1] ?? first
    const axis = turn[0] === tip[0] ? 1 : 0
    const run = tip[axis] - turn[axis]
    const back = (point: Pt, distance: number): Pt => {
      const moved: Pt = [...point]
      moved[axis] -= Math.sign(run) * distance
      return moved
    }
    // At small scales a screen-width border can swallow the final turn.
    // Move the two ends of the preceding run together to keep the approach perpendicular.
    const previous = rest[last - 2]
    const extra = endInset + ARROWHEAD / 2 - Math.abs(run)
    if (previous && extra > 0) {
      rest[last - 2] = back(previous, extra)
      rest[last - 1] = back(turn, extra)
    }
    rest[last] = back(tip, previous ? endInset : Math.min(endInset, Math.abs(run)))
  }
  let d = `M${first[0]} ${first[1]}`
  for (let i = 0; i < rest.length; i++) {
    const corner = rest[i]
    const next = rest[i + 1]
    if (!corner) break
    if (!next) {
      d += ` L${corner[0]} ${corner[1]}`
      break
    }
    const prev = i === 0 ? first : (rest[i - 1] as Pt)
    const inX = Math.sign(corner[0] - prev[0])
    const inY = Math.sign(corner[1] - prev[1])
    const outX = Math.sign(next[0] - corner[0])
    const outY = Math.sign(next[1] - corner[1])
    // Keep the original corner radius until the marker would land on the curve.
    const run = Math.hypot(next[0] - corner[0], next[1] - corner[1])
    const r = Math.min(
      CORNER,
      Math.hypot(corner[0] - prev[0], corner[1] - prev[1]) / 2,
      (run + (i + 1 === last ? endInset : 0)) / 2,
      run,
    )
    d += ` L${corner[0] - inX * r} ${corner[1] - inY * r}`
    d += ` Q${corner[0]} ${corner[1]} ${corner[0] + outX * r} ${corner[1] + outY * r}`
    if (i + 1 === last && r === run) break
  }
  return d
}

type Placed = Omit<Box, "x" | "y"> & { dx: number; reserve?: number }

function labelOf(s: BoardSlice): string {
  if (s.name) return s.name
  if (s.command) return parse(s.command).name
  if (s.read_models?.[0]) return parse(s.read_models[0]).name
  if (s.automation) return s.automation
  if (s.ui) return s.ui.slice(s.ui.indexOf("/") + 1)
  if (s.external_event) return parse(s.external_event).name
  return "slice"
}

/** A command's events are alternatives, so they stand side by side in their lane, and widen it. */
function columnWidth(s: BoardSlice): number {
  const perSystem = new Map<string, number>()
  for (const c of s.calls ?? []) perSystem.set(c.actor, (perSystem.get(c.actor) ?? 0) + 1)
  const beside = Math.max(1, s.events?.length ?? 0, ...perSystem.values())
  return COL_W + (beside - 1) * (CARD_W + STACK_GAP)
}

export function layout(model: Board, measure: Measure, routeTarget: number): Layout {
  // A `reads` entry is a name. Its fields come from where the view is drawn in full.
  const registry = new Map<string, Element>()
  const kinds = new Map<string, Kind>()
  for (const chapter of model.chapters) {
    for (const slice of chapter.slices) {
      for (const rm of slice.read_models ?? []) {
        const el = parse(rm)
        if (!registry.has(el.name)) registry.set(el.name, el)
        kinds.set(el.name, "readModel")
      }
      for (const ev of slice.events ?? []) kinds.set(parse(ev).name, "event")
      if (slice.command) kinds.set(parse(slice.command).name, "command")
      if (slice.external_event) kinds.set(parse(slice.external_event).name, "external")
      for (const call of slice.calls ?? []) kinds.set(parse(call.event).name, "external")
    }
  }

  const messages = model.messages ?? []
  const marked = (own: Message[]) => {
    const mark = markOf(own)
    return { messages: own, ...(mark && { mark }) }
  }

  const columns: Column[] = []
  const chapters: Chapter[] = []
  let x = LABEL_W + LANE_FADE
  model.chapters.forEach((chapter, ci) => {
    if (ci > 0) x += CHAPTER_GAP
    const start = x
    for (const slice of chapter.slices) {
      const w = columnWidth(slice)
      columns.push({
        index: columns.length,
        chapter: ci,
        slice,
        label: labelOf(slice),
        title: words(labelOf(slice)),
        note: gravest(slice.notes),
        // A declaration in no slice is a slice of it alone; what is said about it is said there.
        ...marked(
          messages.filter(
            (m) => m.slice === slice.id || (m.slice === undefined && m.element === alone(slice)),
          ),
        ),
        x,
        cardsW: w,
        w,
      })
      x += w
    }
    if (chapter.slices.length === 0) x += COL_W
    // Assembly leaves the slices in no chapter in a nameless one, last, which has no heading.
    chapters.push({
      name: chapter.name,
      title: words(chapter.name),
      x: start,
      w: x - start,
    })
  })
  // A loose element gets its own column after the story, in a nameless chapter.
  if (model.loose && model.loose.length > 0) {
    if (chapters.length > 0) x += CHAPTER_GAP
    const start = x
    for (const item of model.loose) {
      const el = parse(item.element)
      const card =
        item.kind === "event"
          ? { events: [item.element] }
          : item.kind === "external"
            ? { external_event: item.element }
            : item.kind === "command"
              ? { command: item.element }
              : { read_models: [item.element] }
      const slice: BoardSlice = {
        name: el.name,
        actor: item.actor ?? "",
        aggregate: item.aggregate,
        tests: [],
        ...card,
      }
      columns.push({
        index: columns.length,
        chapter: chapters.length,
        slice,
        label: el.name,
        title: words(el.name),
        note: gravest(model.notes[el.name]),
        ...marked(messages.filter((m) => m.slice === undefined && m.element === el.name)),
        x,
        cardsW: COL_W,
        w: COL_W,
      })
      x += COL_W
    }
    chapters.push({ name: "", title: "", x: start, w: x - start })
  }

  // Draw each element in full once; later cards link back to it.
  const first = new Map<string, Placed>()
  // A screen shows in every slice that names it; its notes go beside the first.
  const screensNoted = new Set<string>()
  let next = 0
  const make = (
    column: number,
    kind: Kind,
    el: Element,
    extra: {
      compact?: boolean
      reference?: boolean
      form?: string[]
      button?: string
      tables?: (Element & { inputs: string[] })[]
      /** The command sent from each row of a view's table. */
      rowButton?: { view: string; text: string }
      /** A screen's notes: its name may be its method's, which a command shares. */
      notes?: Note[]
    } = {},
  ): Placed => {
    const key = `${kind === "external" ? "event" : kind}:${el.name}`
    const colW = columns[column]?.cardsW ?? COL_W
    const earlier = extra.reference ? undefined : first.get(key)
    const mark = markOf(columns[column]?.messages.filter((m) => m.element === el.name) ?? [])
    const w = extra.reference ? REF_W : CARD_W
    const box: Placed = {
      id: `b${next++}`,
      kind,
      name: el.name,
      title: titled(el, w, earlier !== undefined, measure, !!mark),
      fields: el.fields,
      keys: el.keys,
      ...(el.list && { list: true }),
      ...(extra.form === undefined ? {} : { form: extra.form }),
      ...(extra.button === undefined ? {} : { button: extra.button }),
      ...(extra.tables === undefined || extra.tables.length === 0
        ? {}
        : {
            tables: extra.tables.map((view) => {
              const button = extra.rowButton?.view === view.name ? extra.rowButton.text : undefined
              const room = CARD_W - 2 * PAD - (button === undefined ? 0 : ROW_BUTTON_W)
              return {
                name: view.name,
                inputs: view.inputs,
                fields: view.fields,
                ...(view.keys.length === 0 && !view.list && { rows: 1 as const }),
                ...(button !== undefined && { button }),
                ...fitColumns(view.fields, room, measure),
              }
            }),
          }),
      ...(extra.compact || earlier ? { compact: true } : {}),
      ...(earlier ? { canonical: earlier.id } : {}),
      ...(mark && { mark }),
      column,
      dx: extra.reference ? colW - 10 - w : (colW - w) / 2,
      w,
      h: 0,
    }
    box.h = face(box).h
    // An element's notes go on its first card; a gear is the slice's, not an element.
    const own =
      box.compact || kind === "automation"
        ? undefined
        : kind === "ui"
          ? extra.notes
          : model.notes[el.name]
    if (own) box.notes = stickies(own, { column, kind, name: el.name }, words(el.name), measure)
    if (!extra.reference && kind !== "ui" && !first.has(key)) first.set(key, box)
    return box
  }

  // Each row is as tall as its tallest stack of cards. A stack is tiers, each of cards side by side.
  const slots = new Map<string, Placed[][][]>()
  const into = (slot: string, column: number, ...tier: Placed[]) => {
    if (tier.length === 0) return
    const stacks = slots.get(slot) ?? columns.map((): Placed[][] => [])
    slots.set(slot, stacks)
    if (tier.length > 1) {
      const room = columns[column]?.cardsW ?? COL_W
      const start = (room - tier.length * CARD_W - (tier.length - 1) * STACK_GAP) / 2
      tier.forEach((b, j) => {
        b.dx = start + j * (CARD_W + STACK_GAP)
      })
    }
    stacks[column]?.push(tier)
  }
  const edges: Edge[] = []
  const between: Edge[] = []
  const edge = (from: Placed, to: Placed, relation: Edge["relation"]) => {
    const link: Edge = {
      from: from.id,
      to: to.id,
      relation,
      dashed: relation === "query" || relation === "poll",
      points: [],
    }
    edges.push(link)
    if (from.column !== to.column) between.push(link)
  }
  const actorIds: string[] = []
  const useActor = (id: string) => {
    if (!actorIds.includes(id)) actorIds.push(id)
  }
  const eventBoxes = new Map<string, Placed[]>()
  const targets = new Map<number, Placed>()
  const readLinks: { name: string; column: number; consumers: Placed[] }[] = []

  for (const col of columns) {
    const s = col.slice
    const i = col.index
    const uis: Placed[] = []
    let external: Placed | undefined
    let command: Placed | undefined
    let gear: Placed | undefined
    const readModels: Placed[] = []
    const events: Placed[] = []
    const calls: Placed[] = []

    // A screen in each actor's lane.
    if (s.ui !== undefined) {
      const method = s.ui.slice(s.ui.indexOf("/") + 1)
      // The wireframe is the command's form, then a table for each view the screen shows.
      const query = s.context?.map((f) => f.name) ?? []
      const command = s.command ? parse(s.command) : undefined
      // Each view is asked with its context, on every screen that shows it.
      const own = s.read_models?.[0] ? parse(s.read_models[0]).name : undefined
      const tables = (s.views ?? s.read_models?.slice(0, 1) ?? []).map(parse).map((view) => ({
        ...view,
        inputs: model.queries?.[view.name] ?? (view.name === own ? query : []),
      }))
      // The screen fills some of the command's fields from its views; the actor enters the rest.
      const fills = (command && s.mapping?.[command.name]) || {}
      const form = command ? command.fields.filter((f) => !(f in fills)) : []
      // A command filled whole from one view is sent from a row: its button is on each.
      const from = Object.values(fills).flatMap((f) => ("from" in f ? [f.from.split(".")[0]] : []))
      const row = form.length === 0 ? tables.find((t) => t.name === from[0])?.name : undefined
      const screenNotes =
        s.screen && !screensNoted.has(s.screen) ? model.notes[s.screen] : undefined
      if (screenNotes && s.screen) screensNoted.add(s.screen)
      for (const actor of s.actors ?? [s.actor]) {
        const ui = make(
          i,
          "ui",
          { name: s.screen ?? method, fields: query, keys: [] },
          {
            form,
            ...(command && row === undefined ? { button: command.name } : {}),
            tables,
            ...(command && row !== undefined && { rowButton: { view: row, text: command.name } }),
            ...(screenNotes && { notes: screenNotes }),
          },
        )
        uis.push(ui)
        into(`actor:${actor}`, i, ui)
        useActor(actor)
      }
    }
    // An external event a call already ended in triggers from there, as an event does.
    const called = s.external_event && eventBoxes.has(parse(s.external_event).name)
    if (s.external_event && !called) {
      external = make(i, "external", parse(s.external_event))
      into(`actor:${s.actor}`, i, external)
      useActor(s.actor)
    }
    if (s.automation) {
      gear = make(i, "automation", { name: s.automation, fields: [], keys: [] })
      into(`actor:${s.actor}`, i, gear)
      useActor(s.actor)
    } else if (s.external_event && s.command) {
      // A translation needs a gear the JSON does not name.
      gear = make(i, "automation", { name: s.name || "Translate", fields: [], keys: [] })
      into(`actor:${s.runner ?? "system"}`, i, gear)
      useActor(s.runner ?? "system")
    }
    for (const rm of s.read_models ?? []) {
      const box = make(i, "readModel", parse(rm))
      readModels.push(box)
      into("middle:top", i, box)
    }
    if (s.command) {
      command = make(i, "command", parse(s.command))
      into("middle:bottom", i, command)
    }
    for (const ev of s.events ?? []) {
      const box = make(i, "event", parse(ev))
      events.push(box)
      const seen = eventBoxes.get(box.name) ?? []
      seen.push(box)
      eventBoxes.set(box.name, seen)
    }
    into(`stream:${s.aggregate}`, i, ...events)
    // The external event a call ends in, in its system's lane.
    for (const actor of new Set((s.calls ?? []).map((c) => c.actor))) {
      const ended = (s.calls ?? [])
        .filter((c) => c.actor === actor)
        .map((c) => make(i, "external", parse(c.event)))
      calls.push(...ended)
      for (const box of ended) eventBoxes.set(box.name, [...(eventBoxes.get(box.name) ?? []), box])
      into(`actor:${actor}`, i, ...ended)
      useActor(actor)
    }

    if (command) for (const ui of uis) edge(ui, command, "issue")
    if (external) {
      const next = gear ?? command
      if (next) edge(external, next, "trigger")
    }
    if (!command) for (const ui of uis) for (const rm of readModels) edge(rm, ui, "display")
    if (gear && command) edge(gear, command, "issue")
    // A call reads command → external event → the event of ours that keeps its answer, so the
    // command points only at the events that keep none.
    const answered = new Set((s.calls ?? []).flatMap((c) => c.kept ?? []))
    if (command) for (const ev of events) if (!answered.has(ev.name)) edge(command, ev, "record")
    if (command) for (const call of calls) edge(command, call, "response")
    for (const c of s.calls ?? [])
      for (const reply of calls.filter((b) => b.name === parse(c.event).name))
        for (const ev of events.filter((e) => c.kept?.includes(e.name))) edge(reply, ev, "keep")
    for (const read of s.reads ?? []) {
      const consumers = []
      if (read.processor && gear) consumers.push(gear)
      if (read.command && command) consumers.push(command)
      if (consumers.length) readLinks.push({ name: read.name, column: i, consumers })
    }

    // What a trigger points at: the automation, or the view it builds.
    const target = gear ?? readModels[0]
    if (target && (s.external_event ? called : s.trigger)) targets.set(i, target)
  }

  // Resolve after all columns so both consumers share a single view, even for a forward reference.
  for (const { name, column, consumers } of readLinks) {
    let source = first.get(`readModel:${name}`)
    if (!source) {
      source = make(column, "readModel", registry.get(name) ?? { name, fields: [], keys: [] }, {
        compact: true,
        reference: true,
      })
      into("middle:top", column, source)
    }
    for (const consumer of consumers) {
      const poll = consumer.kind === "automation" && columns[column]?.slice.polls === name
      edge(source, consumer, poll ? "poll" : "query")
    }
  }

  // A trigger comes from the event's nearest emission.
  for (const col of columns) {
    const target = targets.get(col.index)
    const trigger = col.slice.trigger ?? col.slice.external_event
    if (!target || !trigger) continue
    const names = (Array.isArray(trigger) ? trigger : [trigger]).map((t) => parse(t).name)
    for (const name of names) {
      const sources = eventBoxes.get(name) ?? []
      const before = sources.filter((b) => b.column < col.index).at(-1)
      const source = before ?? sources[0]
      if (source) edge(source, target, target.kind === "readModel" ? "project" : "trigger")
    }
  }

  // Once even the minimum gap would be lost, give the view and its slice more room.
  const incoming = Map.groupBy(between, (e) => e.to)
  const outgoing = Map.groupBy(between, (e) => e.from)
  const connections = (id: string) =>
    (incoming.get(id)?.length ?? 0) + (outgoing.get(id)?.length ?? 0)
  const growth = new Map<number, number>()
  // A processor can receive both a query and a trigger from the same side.
  for (const stacks of slots.values()) {
    for (const processor of stacks.flat(2)) {
      if (processor.kind !== "automation") continue
      const inputs = incoming.get(processor.id) ?? []
      if (inputs.length > 1) growth.set(processor.column, 2 * (inputs.length - 1) * LINE_SPACING)
    }
  }
  for (const view of first.values()) {
    if (view.kind !== "readModel") continue
    const count = connections(view.id)
    const minWidth = portSpan(count, CHANNEL_PAD)
    if (minWidth <= view.w) continue
    const room = columns[view.column]?.cardsW ?? COL_W
    view.w = minWidth
    view.dx = (room - view.w) / 2
    const needed = minWidth + 2 * PAD_X - room
    growth.set(view.column, Math.max(growth.get(view.column) ?? 0, needed))
  }

  // Every visible name gets up to two padded lines at its narrowest width.
  // Borrow from the gap first, keeping enough room for an arrowhead.
  const insets = new Map<string, number>()
  const inset = (slot: string) => insets.get(slot) ?? 0
  for (const [slot, stacks] of slots) {
    for (const stack of stacks) {
      const gap = stack.length > 1 ? STACK_GAP : SLOT_GAP
      for (const box of stack.flat()) {
        const scale = MIN_NAME_WIDTH / box.w
        const { room, font, line, pad } = summaryHeader(box.w, scale)
        const lines = measure(summaryText(box), font) > room ? 2 : 1
        const needed = (lines * line + 2 * pad) / scale
        const available = box.h + gap - ARROWHEAD
        box.summaryHeight = Math.max(available, needed)
        if (needed <= available) continue
        box.reserve = (needed - available) / 2
        insets.set(slot, Math.max(inset(slot), box.reserve))
      }
    }
  }
  // Align top edges. Below each card use space a taller neighbor already leaves.
  const tierHeight = (tier: Placed[], slot: string) =>
    inset(slot) + Math.max(...tier.map((b) => b.h + (b.reserve ?? 0)))
  const stackHeight = (stack: Placed[][], slot: string) =>
    stack.reduce((sum, tier) => sum + tierHeight(tier, slot), 0) +
    Math.max(0, stack.length - 1) * STACK_GAP
  const slotHeight = (slot: string) =>
    Math.max(0, ...(slots.get(slot) ?? []).map((stack) => stackHeight(stack, slot)))

  const rows: Row[] = []
  const boxes: Box[] = []
  const place = (slot: string, top: number) => {
    for (const stack of slots.get(slot) ?? []) {
      let y = top + inset(slot)
      for (const tier of stack) {
        for (const { dx, reserve: _, ...b } of tier)
          boxes.push({
            ...b,
            x: (columns[b.column]?.x ?? 0) + dx + (growth.get(b.column) ?? 0) / 2,
            y,
          })
        y += tierHeight(tier, slot) + STACK_GAP
      }
    }
  }

  // A slice with notes gets a rail beside it, so its notes take width, not height.
  const noted = (col: Column) =>
    col.slice.notes !== undefined ||
    [...slots.values()].some((stacks) =>
      stacks[col.index]?.some((tier) => tier.some((b) => b.notes)),
    )
  const before = columns.map((col) => col.x)
  const rails = columns.filter(noted)
  const extra = new Map(growth)
  for (const { index } of rails) extra.set(index, (extra.get(index) ?? 0) + NOTE_W + NOTE_GAP)
  const shiftAt = (x: number) =>
    [...extra].reduce((sum, [i, delta]) => sum + ((before[i] ?? 0) < x ? delta : 0), 0)
  for (const chapter of chapters) {
    const end = chapter.x + chapter.w
    chapter.x += shiftAt(chapter.x)
    chapter.w = end + shiftAt(end) - chapter.x
  }
  const railX = new Map<Column, number>()
  for (const col of columns) {
    col.x += shiftAt(before[col.index] ?? 0)
    col.cardsW += growth.get(col.index) ?? 0
    col.w += extra.get(col.index) ?? 0
    if (!rails.includes(col)) continue
    // A note stands NOTE_GAP right of the cards, and the column ends PAD_X after it, as it begins.
    railX.set(col, col.x + col.cardsW - PAD_X + NOTE_GAP)
  }
  const width =
    PAD_X + Math.max(0, ...chapters.map((c) => c.x + c.w), ...columns.map((c) => c.x + c.w))

  // A chapter's notes stand above its band, left to right from its left edge, wrapping within its
  // width; the canvas makes a row for them as tall as the tallest, and none for no notes.
  const top = HEADER_H - CHAPTER_H - BAND_GAP
  let above = 0
  for (const [chapter, at] of chapters.entries()) {
    const notes = model.notes[at.name]
    if (!notes) continue
    let [x, y, row] = [at.x, top, 0]
    at.notes = stickies(notes, { chapter }, at.title, measure).map((n) => {
      if (x > at.x && x + NOTE_W > at.x + at.w) [x, y, row] = [at.x, y + row + STICKY_GAP, 0]
      const placed = { ...n, x, y }
      x += NOTE_W + STICKY_GAP
      row = Math.max(row, n.h)
      return placed
    })
    above = Math.max(above, y + row - top + NOTE_GAP)
  }

  const nameY = HEADER_H + above

  // A rail lines each note up with the top of what it is about, the slice's with its first card,
  // and pushes a note down only to clear the one above. Returns where the lowest note placed ends.
  const railEnd = new Map<Column, number>()
  for (const col of rails) col.notes = []
  const stack = (col: Column, list: readonly Sticky[], at: number) => {
    const from = Math.max(at, railEnd.get(col) ?? at)
    for (const n of list) {
      col.notes?.push({ ...n, x: railX.get(col) ?? col.x, y: from + n.y })
      railEnd.set(col, from + n.y + n.h + STICKY_GAP)
    }
  }
  const rail = (cards: readonly Box[]) => {
    let end = 0
    for (const b of [...cards].sort((a, b) => a.y - b.y)) {
      const col = columns[b.column]
      if (!col || !railX.has(col)) continue
      if (!railEnd.has(col)) {
        railEnd.set(col, b.y)
        if (col.slice.notes)
          stack(col, stickies(col.slice.notes, { column: col.index }, col.title, measure), b.y)
      }
      if (b.notes) stack(col, b.notes, b.y)
      end = Math.max(end, (railEnd.get(col) ?? 0) - STICKY_GAP)
    }
    return end
  }
  // A lane is as tall as its cards, or the notes beside them: nothing overflows its lane.
  const lane = (y: number, h: number, place: () => void) => {
    const from = boxes.length
    place()
    return Math.max(h, rail(boxes.slice(from)) + LANE_PAD - y)
  }
  let y = nameY + NAME_H
  const actors = new Map(model.actors.map((a) => [a.id, a]))
  // Every actor gets a lane, used or not; an outside system's goes beneath our streams.
  const ids = [...model.actors.map((a) => a.id), ...actorIds.filter((id) => !actors.has(id))]
  const outside = (id: string) => actors.get(id)?.type === "external"
  const lanes = (ids: string[]) => {
    for (const id of ids) {
      const slot = `actor:${id}`
      const h = lane(y, slotHeight(slot) + 2 * LANE_PAD, () => place(slot, y + LANE_PAD))
      const actor = actors.get(id)
      const label = id === "system" ? "Automations" : words(actor?.name ?? id)
      const sub =
        id === "system" || actor?.type === "system"
          ? "System"
          : actor?.type === "admin"
            ? "Admin"
            : actor?.type === "external"
              ? "External"
              : "Actor"
      rows.push({ id: slot, label, sub, kind: "actor", y, h })
      y += h
    }
  }
  lanes(ids.filter((id) => !outside(id)))

  // Commands can share a baseline with views in other slices. Only a
  // query drawn in the same column needs a second tier.
  const upper = slots.get("middle:top")
  const lower = slots.get("middle:bottom")
  const stacked = upper?.some((stack, i) => stack.length && lower?.[i]?.length)
  if (!stacked) {
    const shared = Math.max(inset("middle:top"), inset("middle:bottom"))
    insets.set("middle:top", shared)
    insets.set("middle:bottom", shared)
  }
  const offset = stacked ? slotHeight("middle:top") + SLOT_GAP : 0
  const height = Math.max(slotHeight("middle:top"), offset + slotHeight("middle:bottom"))
  const middleH = lane(y, height + 2 * LANE_PAD, () => {
    place("middle:top", y + LANE_PAD)
    place("middle:bottom", y + LANE_PAD + offset)
  })
  rows.push({ id: "middle", label: "Interaction", kind: "middle", y, h: middleH })
  y += middleH

  for (const agg of model.aggregates) {
    const slot = `stream:${agg.id}`
    const h = lane(y, Math.max(slotHeight(slot), COMPACT_H) + 2 * LANE_PAD, () =>
      place(slot, y + LANE_PAD),
    )
    rows.push({ id: slot, label: words(agg.name), sub: "Stream", kind: "stream", y, h })
    y += h
  }
  lanes(ids.filter(outside))

  const byId = new Map(boxes.map((b) => [b.id, b]))
  const ends = (e: Edge) => [byId.get(e.from), byId.get(e.to)] as [Box, Box]
  const entering = apart(edges, byId)
  const fan = (e: Edge, input: boolean) => {
    const id = input ? e.to : e.from
    const inputs = incoming.get(id) ?? []
    const outputs = outgoing.get(id) ?? []
    const group = input ? inputs : outputs
    const i = group.indexOf(e)
    if (i < 0) return input ? entering(e) : 0
    const width = byId.get(id)?.w ?? CARD_W
    if (inputs.length && outputs.length) {
      const offset = arrowOffsets(width, inputs.length, outputs.length)
      return offset(inputs.length + (input ? -i - 1 : i))
    }
    const direction = input ? -1 : 1
    if (group.length * LINE_SPACING > width / 2 - FAN) {
      return direction * arrowOffsets(width, group.length, 0)(i)
    }
    return direction * (i + 1) * LINE_SPACING
  }
  const fanFrom = (e: Edge) => fan(e, false)
  const fanTo = (e: Edge) => fan(e, true)
  const cards = (): Rect[] => [
    ...boxes,
    ...columns.flatMap((c) => (c.notes ?? []).map((n) => ({ ...n, w: NOTE_W }))),
  ]
  // Reserve every possible slice border, so selecting a slice never has to move a route.
  const boundaries = columns.flatMap((col) =>
    [col.x + SLICE_INSET, col.x + col.w - SLICE_INSET].map((x): Pt[] => [
      [x, 0],
      [x, Infinity],
    ]),
  )
  // The direct routes, in order, each clear of the ones before it.
  const straight = (reserved: Map<Edge, Pt[]>) => {
    const lines: Pt[][] = [...boundaries, ...reserved.values()]
    return new Map(
      edges.map((e) => {
        if (reserved.has(e)) return [e, reserved.get(e)]
        const [a, b] = ends(e)
        const route = direct(a, b, cards(), lines, fanFrom(e), fanTo(e))
        if (route) lines.push(route)
        return [e, route]
      }),
    )
  }

  // Make room for tracks only in the lanes that need them.
  const insertSpace = (top: number, height: number) => {
    if (height <= 0) return
    for (const b of boxes) if (b.y >= top) b.y += height
    for (const r of rows) if (r.y >= top) r.y += height
    for (const col of columns) for (const n of col.notes ?? []) if (n.y >= top) n.y += height
    y += height
  }
  // A view directly below its screen needs no turn.
  const returns = edges.filter((edge) => {
    const [a, b] = ends(edge)
    if (a.column !== b.column) return true
    if (b.y >= a.y) return false
    return edge.relation !== "display" || !direct(a, b, cards())
  })
  const channel = (e: Edge, via: number, side?: number): Pt[] => {
    const [a, b] = ends(e)
    // Within a slice the upward route uses the left margin, leaving the
    // right margin clear for the call that produced an external event.
    if (side !== undefined && a.column === b.column) {
      const path = around(a, b, cards())
      return path.map(([x, y], i): Pt => [x, i < 2 ? via : y])
    }
    const sx = a.x + a.w / 2 + fanFrom(e)
    const tx = b.x + b.w / 2 + fanTo(e)
    const start: Pt[] =
      side !== undefined
        ? [[side, via]]
        : [
            [sx, a.y + a.h],
            [sx, via],
          ]
    const up: Pt[] = [...start, [tx, via], [tx, b.y + b.h]]
    if (b.kind !== "automation" && a.column !== b.column && !blocked(up, cards(), [a, b], []))
      return up
    // Leave the processor's bottom edge free for the command it issues.
    const x = a.x <= b.x ? b.x : b.x + b.w
    const inputs = incoming.get(b.id) ?? []
    const gap = DETOUR + Math.max(0, inputs.indexOf(e)) * LINE_SPACING
    const margin = x + (a.x <= b.x ? -gap : gap)
    const mid = b.y + b.h / 2
    return [...start, [margin, via], [margin, mid], [x, mid]]
  }
  const reserved = new Map<Edge, Pt[]>()
  const tracks = new Map<Edge, number>()
  for (const row of rows) {
    const bottom = row.y + row.h
    const spans = returns.flatMap((edge) => {
      const [a, b] = ends(edge)
      if (a.y < row.y || a.y >= bottom) return []
      const left = Math.min(a.x, b.x)
      const right = Math.max(a.x + a.w, b.x + b.w)
      const event = isEvent(a)
      const distance = event ? Math.abs(a.x + a.w / 2 - (b.x + b.w / 2)) : right - left
      const approach = event && edge.relation === "project" ? Math.sign(a.column - b.column) : 0
      return [{ edge, left, right, source: event ? a.x : 0, distance, approach, event }]
    })
    if (!spans.length) continue

    // Events appear in model order from left to right. Give the first event
    // the deepest free tracks, nesting shorter runs inside its longest one.
    spans.sort((a, b) => a.source - b.source || b.distance - a.distance)

    // Work from the nearest target out. A farther arrow can pass below the
    // nearer one on the same side, but must drop below an intervening event.
    if (spans.some((span) => span.event)) {
      const groups = new Map<string, Edge[]>()
      const obstacles = cards()
      for (const [i, { edge }] of [...spans.entries()].reverse()) {
        const [a, b] = ends(edge)
        if (!isEvent(a) || b.y + b.h >= a.y) continue
        const side = a.column < b.column ? a.x + a.w : a.x
        // A note becomes a badge at the center of the right edge in Fit.
        if (side !== a.x && a.notes?.length) continue
        const key = `${a.id}:${side}`
        const group = [...(groups.get(key) ?? []), edge]
        // Grow within the space already reserved for this card. Overflow
        // takes the bottom route rather than crowding the next lane.
        const height = Math.max(a.h, portSpan(group.length, LINE_SPACING))
        if (height > (a.summaryHeight ?? a.h)) continue
        const paths = group.map((e, j) => {
          const offset = j - (group.length - 1) / 2
          return { e, offset, path: channel(e, a.y + height / 2 + offset * LINE_SPACING, side) }
        })
        const turn = paths.at(-1)?.path[1]
        if (!turn || Math.abs(turn[0] - side) < DETOUR) continue
        if (
          spans.slice(i + 1).some((other) => {
            if (group.includes(other.edge)) return false
            const [c, d] = ends(other.edge)
            return shared(side, turn[0], c.x + c.w / 2, d.x + d.w / 2)
          })
        )
          continue
        const lines = [...boundaries]
        for (const [e, path] of reserved) if (!group.includes(e)) lines.push(path)
        if (paths.some(({ e, path }) => blocked(path, obstacles, ends(e), lines))) continue
        groups.set(key, group)
        a.h = height
        a.sidePorts = Math.max(a.sidePorts ?? 0, group.length)
        row.sidePorts = Math.max(row.sidePorts ?? 0, group.length)
        for (const { e, offset, path } of paths) {
          e.sideOffset = offset
          reserved.set(e, path)
        }
      }
    }

    const levels: (typeof spans)[] = []
    const obstacles = cards().filter((c) => c.y >= row.y && c.y < bottom)
    let extra = Math.max(0, ...obstacles.map((b) => b.y + b.h + LANE_PAD - bottom))
    for (const span of spans) {
      if (reserved.has(span.edge)) continue
      // Updates from opposite sides turn into separate ports on the same view.
      let index = levels.findIndex((level) =>
        level.every(
          (other) =>
            !shared(span.left, span.right, other.left, other.right) ||
            (span.edge.to === other.edge.to && span.approach * other.approach < 0),
        ),
      )
      if (index < 0) index = levels.push([]) - 1
      levels[index]?.push(span)

      // Event routes clear only the obstacles they pass. Keep the full
      // interaction band free for branches from commands to their events.
      const track = bottom - (index + 1) * LINE_SPACING
      for (const card of obstacles) {
        if (span.event && !shared(span.left, span.right, card.x, card.x + card.w)) continue
        extra = Math.max(extra, card.y + card.h + TURN_CLEARANCE - track)
      }
    }
    insertSpace(bottom, extra)
    row.h += extra
    row.tracks = levels.length
    for (const [i, level] of levels.entries()) {
      for (const { edge } of level) {
        edge.track = i + 1
        tracks.set(edge, row.y + row.h - edge.track * LINE_SPACING)
      }
    }
  }

  // Lane positions are final now. Reserve their dividers alongside the slice borders.
  for (const row of rows)
    boundaries.push([
      [0, row.y],
      [width, row.y],
    ])
  for (const [e, via] of tracks) reserved.set(e, channel(e, via))
  const routes = straight(reserved)
  const drawn = [...boundaries, ...routes.values()].filter((route) => route !== undefined)
  for (const e of edges) {
    const [a, b] = ends(e)
    e.points = routes.get(e) ?? around(a, b, cards(), drawn)
    drawn.push(e.points)
  }

  spaceArrows(edges, byId, cards(), boundaries)
  const specs: Spec[] = columns.flatMap((col) => {
    const view = col.slice.command ? undefined : col.slice.read_models?.[0]
    // An empty then says what happens: a state view's screen shows no rows; with no when, nothing.
    const [about, nothing] = view
      ? [parse(view).name, "no rows"]
      : [col.slice.name, "nothing happens"]
    const none: SpecStep = {
      word: "then",
      cards: [{ kind: "description", name: about, lines: [nothing] }],
    }
    return col.slice.tests.map((t) => {
      const steps: [SpecStep["word"], string[]][] = [
        ["given", t.given],
        ["when", t.when ? [t.when] : []],
        ["then", t.then],
      ]
      return {
        column: col.index,
        title: t.name,
        steps: steps
          .filter(([, clauses]) => clauses.length > 0)
          .map(([word, clauses]) => ({
            word,
            cards: clauses.map((clause): SpecCard => {
              const { name, lines, error, described } = parseClause(clause)
              // A view's when is the context its screen asks for.
              const asked = word === "when" && !col.slice.command
              const kind = error
                ? "error"
                : described
                  ? "description"
                  : asked
                    ? "ui"
                    : (kinds.get(name) ?? "command")
              return { kind, name, lines }
            }),
          }))
          .concat(t.then.length === 0 && (view || !t.when) ? [none] : []),
      }
    })
  })

  const placed = new Set(columns.flatMap((c) => c.messages))
  return {
    routeTarget,
    trackSpacing: LINE_SPACING,
    width,
    height: y + LANE_PAD,
    nameY,
    chapters,
    columns,
    rows,
    boxes,
    edges,
    specs,
    model: marked(messages.filter((m) => !placed.has(m))),
  }
}

/**
 * What is selected: the model's own messages, a chapter, or a slice, within it a card by kind and
 * name, open at full width or not.
 */
export type Selection =
  | "model"
  | { chapter: number }
  | { column: number; kind?: Kind; name?: string }

/** Follow the model from left to right, then down each slice, starting at the selection. */
export function nextNote(
  layout: Layout,
  at: Scope | null,
  index: number | undefined,
  delta: 1 | -1,
): NoteTarget | undefined {
  const stops: NoteTarget[] = []
  const current = hashOf(at)
  const seen = new Set<string>()
  let next = delta > 0 ? 0 : -1
  function visit(to: Scope, notes?: readonly Note[]) {
    // A shared screen appears in each actor's lane, with the same address and notes.
    const address = hashOf(to)
    if (seen.has(address)) return
    seen.add(address)
    const count = notes?.length ?? 0
    if (address === current) {
      const edge = delta > 0 ? 0 : count - 1
      next = stops.length + (index === undefined ? edge : index + delta)
    }
    for (let i = 0; i < count; i++) stops.push({ to, index: i })
  }

  const columns = Map.groupBy(layout.columns, (col) => col.chapter)
  const boxes = Map.groupBy(layout.boxes, (box) => box.column)
  for (const [chapter, group] of layout.chapters.entries()) {
    visit({ chapter }, group.notes)
    for (const col of columns.get(chapter) ?? []) {
      const column = col.index
      // A draft can have notes before it has any cards or a canvas rail.
      visit({ column }, col.slice.notes)
      for (const box of boxes.get(column) ?? []) {
        visit({ column, kind: box.kind, name: box.name }, box.notes)
      }
    }
  }
  return stops.at(next) ?? stops[0]
}

/** A selection as the URL hash, so Back works and every view is a link. */
export function hashOf(sel: Selection | null): string {
  if (!sel) return ""
  if (sel === "model") return "#model"
  if ("chapter" in sel) return `#ch${sel.chapter}`
  const card = sel.kind && sel.name ? `/${sel.kind}/${encodeURIComponent(sel.name)}` : ""
  return `#c${sel.column}${card}`
}

export function fromHash(hash: string): Selection | null {
  if (hash === "#model") return "model"
  const chapter = hash.match(/^#ch(\d+)$/)
  if (chapter) return { chapter: Number(chapter[1]) }
  const m = hash.match(/^#([cs])(\d+)(?:\/(\w+)\/(.*))?$/)
  if (!m) return null
  return {
    column: Number(m[2]),
    ...(m[3] && m[4] && { kind: m[3] as Kind, name: decodeURIComponent(m[4]) }),
  }
}

/** The one element a slice of a declaration in no slice holds, if that is what it is. */
function alone(s: BoardSlice): string | undefined {
  if (s.screen || s.automation || s.trigger) return undefined
  const all = [
    ...(s.command ? [s.command] : []),
    ...(s.events ?? []),
    ...(s.read_models ?? []),
    ...(s.external_event ? [s.external_event] : []),
  ]
  return all.length === 1 && all[0] ? parse(all[0]).name : undefined
}

export function touches(edge: Link, id: string) {
  return edge.from === id || edge.to === id
}

// What starts a step comes before the views it queries.
const queriesLast = (a: Edge, b: Edge) =>
  Number(a.relation === "query") - Number(b.relation === "query")

/** Follow each slice step back to its inputs, stopping at the first card outside the slice. */
export function sliceRows(layout: Layout, cards: Box[]) {
  const local = new Set(cards.map((box) => box.id))
  const byId = new Map(layout.boxes.map((box) => [box.id, box]))
  const inputs = layout.edges.filter((edge) => local.has(edge.to)).sort(queriesLast)
  const incoming = Map.groupBy(inputs, (edge) => edge.to)
  const seen = new Set<string>()
  const rows: { box: Box; label?: string }[] = []
  const visit = (box: Box, via?: Edge) => {
    if (seen.has(box.id)) return
    seen.add(box.id)
    for (const edge of incoming.get(box.id) ?? []) {
      const source = byId.get(edge.from)
      if (source) visit(source, edge)
    }
    const input = via && ["trigger", "poll", "project", "query"].includes(via.relation)
    rows.push(input ? { box, label: RELATION[via.relation][1] } : { box })
  }
  // Start with outcomes so even a query drawn above its trigger stays beside its consumer.
  const sources = new Set(inputs.map((edge) => edge.from))
  for (const box of cards) if (!sources.has(box.id)) visit(box)
  for (const box of cards) visit(box)
  return rows.length > 1 ? rows : []
}

/** Inspector rows in flow order. Card IDs keep repeated names separate. */
export function connectionRows(layout: Layout, selected: Box) {
  const { id } = selected
  const byId = new Map(layout.boxes.map((box) => [box.id, box]))
  const rows: { box: Box; label: string; relation: Edge["relation"] }[] = []
  const edges = layout.edges.filter((edge) => touches(edge, id)).sort(queriesLast)
  for (const incoming of [true, false]) {
    for (const edge of edges) {
      if ((incoming ? edge.to : edge.from) !== id) continue
      const next = byId.get(incoming ? edge.from : edge.to)
      if (!next) continue
      const label = RELATION[edge.relation][incoming ? 1 : 0]
      rows.push({ box: next, label, relation: edge.relation })
    }
  }
  return rows
}

/** The card a selection names, if it is drawn. */
export function boxOf(layout: Layout, sel: Selection | null): Box | undefined {
  if (!sel || sel === "model" || !("column" in sel)) return undefined
  // A declaration in no slice is a slice of that one element alone: selecting it selects the element.
  if (!sel.name) {
    const s = layout.columns[sel.column]?.slice
    return s && alone(s) ? layout.boxes.find((b) => b.column === sel.column) : undefined
  }
  return layout.boxes.find(
    (b) => b.column === sel.column && b.kind === sel.kind && b.name === sel.name,
  )
}

/** A step of the header's path to what is selected, and what a click on it selects. */
export interface Crumb {
  level: "model" | "chapter" | "slice" | "card"
  text: string
  to: Selection | null
}

/**
 * The model's name, then the selected chapter, or the selected slice's chapter, the slice and the
 * selected card's element, as words. A slice in no chapter skips it.
 */
export function crumbs(name: string, layout: Layout | null, sel: Selection | null): Crumb[] {
  const path: Crumb[] = [{ level: "model", text: name, to: null }]
  if (!layout || !sel || sel === "model") return path
  const column = "column" in sel ? layout.columns[sel.column] : undefined
  const chapter = "chapter" in sel ? sel.chapter : column?.chapter
  const title = chapter === undefined ? undefined : layout.chapters[chapter]?.title
  if (chapter !== undefined && title) path.push({ level: "chapter", text: title, to: { chapter } })
  if (!column || !("column" in sel)) return path
  path.push({ level: "slice", text: column.title, to: { column: column.index } })
  const box = boxOf(layout, sel)
  if (box) {
    const title = words(box.name)
    const kind = KIND[box.kind]
    const text = title === column.title ? kind.charAt(0).toUpperCase() + kind.slice(1) : title
    path.push({ level: "card", text, to: sel })
  }
  return path
}

/** The edges that come from or go to another chapter, which focusing `chapter` dims. */
export function outside(layout: Layout, chapter: number): Set<number> {
  const chapterOf = new Map(layout.boxes.map((b) => [b.id, layout.columns[b.column]?.chapter]))
  const inside = (id: string) => chapterOf.get(id) === chapter
  return new Set(layout.edges.flatMap((e, i) => (inside(e.from) && inside(e.to) ? [] : [i])))
}

/** How far a fitted selection zooms at most: its card text at 1.25 times its size. */
export const MAX_ZOOM = 1.25
/** Room left between a fitted selection and the viewport's edges. */
export const FIT_MARGIN = 24

/** What the canvas fits and fades the other lanes for: a slice, or a chapter, all its slices and its notes. */
export type Scope = Exclude<Selection, "model">

export const isSlice = (scope: Scope | null): scope is { column: number } =>
  scope !== null && "column" in scope && scope.name === undefined

/** The event or polled view that starts an automation can live in another slice. */
function automationStart(layout: Layout, cards: Box[]) {
  const processor = cards.find((b) => b.kind === "automation")
  const start =
    processor &&
    layout.edges.find(
      (e) => e.to === processor.id && (e.relation === "trigger" || e.relation === "poll"),
    )
  return start && layout.boxes.find((b) => b.id === start.from)
}

function streamAt(rows: Row[], box: Box) {
  return rows.find((r) => r.kind === "stream" && box.y >= r.y && box.y < r.y + r.h)
}

/** A distant event contributes its source lane to the frame without widening the selection. */
function scoped(layout: Layout, scope: Scope) {
  const columns =
    "column" in scope
      ? layout.columns.filter((c) => c.index === scope.column)
      : layout.columns.filter((c) => c.chapter === scope.chapter)
  const inside = new Set(columns.map((c) => c.index))
  const cards = layout.boxes.filter((b) => inside.has(b.column))
  const targets = new Set(cards.map((b) => b.id))
  const sources = new Set(
    layout.edges.filter((e) => e.relation === "project" && targets.has(e.to)).map((e) => e.from),
  )
  const streams = new Set<Row>()
  for (const box of layout.boxes) {
    if (!sources.has(box.id)) continue
    const row = streamAt(layout.rows, box)
    if (row) streams.add(row)
  }
  const extra: { y: number; h: number }[] = [...streams]
  if ("column" in scope) {
    const start = automationStart(layout, cards)
    if (start && isEvent(start) && start.column !== scope.column) cards.push(start)
  } else {
    extra.push(
      { y: layout.nameY - CHAPTER_H - BAND_GAP, h: CHAPTER_H },
      ...(layout.chapters[scope.chapter]?.notes ?? []),
    )
  }
  return { columns, cards, streams, extra }
}

/**
 * A scope's extent, as its outline draws it: its slices side by side, from their names, or the
 * chapter's notes and band above them, down to the last card, note or trigger bend.
 */
export function bounds(layout: Layout, scope: Scope) {
  const { columns, cards, extra } = scoped(layout, scope)
  if (columns.length === 0) return undefined
  const items = [
    { y: layout.nameY, h: NAME_H },
    ...cards,
    ...columns.flatMap((c) => c.notes ?? []),
    ...extra,
  ]
  // A turn below an event belongs in the frame even when it is the lowest point.
  const ids = new Set(cards.map((b) => b.id))
  for (const edge of layout.edges) {
    if (edge.points.length < 4 || edge.points[0]?.[0] !== edge.points[1]?.[0]) continue
    if (!ids.has(edge.from) && !ids.has(edge.to)) continue
    const turn = edge.points[1]
    if (turn) items.push({ y: turn[1], h: 0 })
  }
  const x = Math.min(...columns.map((c) => c.x))
  const y = Math.min(...items.map((b) => b.y))
  return {
    x,
    y,
    w: Math.max(...columns.map((c) => c.x + c.w)) - x,
    h: Math.max(...items.map((b) => b.y + b.h)) - y,
  }
}

// When a name no longer fits across a card, the chapter and slice guide the reader.
export const MIN_NAME_WIDTH = 48

export function summaryHeader(w: number, scale: number) {
  const width = w * scale
  // Switch the whole board to smaller type when a standard two-line title
  // can no longer hold two padded summary lines even with its share of the gap.
  const available = (COMPACT_H + TITLE_LINE + SLOT_GAP - ARROWHEAD) * scale
  const type = available < 2 * (SUMMARY.line + SUMMARY.pad) ? SMALL : SUMMARY
  // Match the inset of a single-line card as it approaches detail zoom.
  const pad = Math.max(type.pad, (COMPACT_H * scale - type.line) / 2)
  return { ...type, pad, icon: 0, x: width / 2, room: width - 2 * type.pad }
}

/** The icon and title share the first line's center. Only the name fills a summary card. */
export function cardHeader(box: Pick<Box, "w" | "h" | "title">, scale: number) {
  if (scale === 1) {
    return { x: TITLE_X, y: COMPACT_H / 2, icon: ICON_SIZE, line: TITLE_LINE, font: undefined }
  }
  const header = summaryHeader(box.w, scale)
  const y = (box.h - ((box.title.length - 1) * header.line) / scale) / 2
  return { ...header, y }
}

export const summaryText = (box: Pick<Box, "name" | "list">) =>
  words(box.name) + (box.list ? "[]" : "")

// Count complete lines inside the inset, rounded to the nearest screen pixel.
export const summaryLines = (
  height: number,
  scale: number,
  { line, pad }: ReturnType<typeof summaryHeader>,
) => Math.max(1, Math.floor((Math.round(height * scale) - 2 * pad) / line))

function summaryTitle(box: Box, scale: number, measure: Measure) {
  const header = summaryHeader(box.w, scale)
  const count = summaryLines(box.summaryHeight ?? box.h, scale, header)
  const title = fitLines(summaryText(box), header.room, count, (s) => measure(s, header.font))
  return { header, title }
}

// When a card changes height, move its ends and the adjacent horizontal runs together.
function reattach(layout: Layout, boxes: Box[]) {
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const original = new Map(layout.boxes.map((b) => [b.id, b]))
  return layout.edges.map((edge) => {
    const points = edge.points.slice()
    const attach = (id: string, end: number, neighbor: number) => {
      const box = byId.get(id)
      const old = original.get(id)
      const tip = edge.points[end]
      const next = edge.points[neighbor]
      if (!box || !old || !tip || !next) return
      if (tip[0] === next[0]) {
        points[end] = [tip[0], tip[1] === old.y ? box.y : box.y + box.h]
      } else {
        const y =
          end === 0 && edge.sideOffset !== undefined
            ? box.y + box.h / 2 + edge.sideOffset * layout.trackSpacing
            : box.y + ((tip[1] - old.y) / old.h) * box.h
        points[end] = [tip[0], y]
        if (points.length > 2) points[neighbor] = [next[0], y]
      }
    }
    attach(edge.from, 0, 1)
    attach(edge.to, points.length - 1, points.length - 2)
    return { ...edge, points }
  })
}

// Center names on the shared row, independent of the fields hidden by zoom.
export function summaryDrawing(layout: Layout, scale: number, measure: Measure) {
  // Align cards sharing a detail top edge within the space their routes leave free.
  const rows = new Map<number, { top: number; bottom: number }>()
  const frames = layout.boxes.map((box) => {
    const available = box.summaryHeight ?? box.h
    const { header, title } = summaryTitle(box, scale, measure)
    const pixels = title.length * header.line + 2 * header.pad
    const visible = box.w * scale >= MIN_NAME_WIDTH
    const content = visible ? Math.min(available, pixels / scale) : box.h
    const h = Math.max(content, portSpan(box.sidePorts ?? 0, layout.trackSpacing))
    const center = box.y + box.h / 2
    const travel = visible ? Math.max(0, available - h) / 2 : 0
    const top = center - travel
    const bottom = center + travel
    const row = rows.get(box.y) ?? { top, bottom }
    row.top = Math.max(row.top, top)
    row.bottom = Math.min(row.bottom, bottom)
    rows.set(box.y, row)
    return { box, title, h, top, bottom, row }
  })
  const boxes = frames.map(({ box, title, h, top, bottom, row }) => {
    // When the ranges don't intersect, keep each frame inside its own clearance.
    const mid = Math.max(top, Math.min(bottom, (row.top + row.bottom) / 2))
    return { ...box, title, y: mid - h / 2, h }
  })
  const edges = reattach(layout, boxes)
  const byId = new Map(boxes.map((b) => [b.id, b]))
  // Hidden fields no longer obstruct the horizontal runs. Move the tracks
  // together to preserve both the order of turns and the pointer targets.
  for (const row of layout.rows) {
    if (!row.tracks) continue
    const inside = (b: Box | undefined) =>
      b && b.y + b.h / 2 >= row.y && b.y + b.h / 2 < row.y + row.h
    const cards = boxes.filter(inside)
    if (!cards.some(isEvent)) continue
    const routes = edges.filter((e) => e.track && inside(byId.get(e.from)))
    let lift = Infinity
    for (const edge of routes) {
      const start = edge.points[1]
      const end = edge.points[2]
      if (!start || !end) continue
      for (const b of cards) {
        if (shared(start[0], end[0], b.x, b.x + b.w))
          lift = Math.min(lift, start[1] - b.y - b.h - TURN_CLEARANCE)
      }
    }
    if (lift > 0 && Number.isFinite(lift))
      for (const edge of routes) {
        for (const i of [1, 2]) {
          const point = edge.points[i]
          if (point) edge.points[i] = [point[0], point[1] - lift]
        }
      }
  }
  return { boxes, edges }
}

export type NoteBadge = NoteTarget &
  Pick<Sticky, "subject" | "text" | "kind" | "x" | "y"> & {
    count?: number
  }

/** Compact badges follow their visible owner. The paper positions only apply at detail zoom. */
export function noteBadges(layout: Layout, boxes: Box[], scale: number, measure: Measure) {
  const badges: NoteBadge[] = []
  const step = 2 * MARK_R + SUMMARY_PAD
  const row = (notes: readonly Sticky[], left: number, y: number, room: number) => {
    const first = notes[0]
    if (!first) return
    const x = left + MARK_R / scale
    if (notes.length * step - SUMMARY_PAD <= room) {
      for (const [i, { to, index, kind, subject, text }] of notes.entries()) {
        badges.push({ to, index, kind, subject, text, x: x + (i * step) / scale, y })
      }
      return
    }
    // Retain every subject and message when only the most urgent badge fits.
    const count = notes.length
    // A combined badge about several cards opens the slice that lists them all.
    const to = first.to
    badges.push({
      to: "column" in to && notes.some((n) => n.to !== to) ? { column: to.column } : to,
      ...(count === 1 && { index: first.index }),
      kind: gravest(notes) ?? first.kind,
      subject: first.subject,
      text: notes
        .map((n) => (n.subject === first.subject ? n.text : `${n.subject}: ${n.text}`))
        .join("\n"),
      x,
      y,
      ...(count > 1 && step + measure(String(count), "summary") <= room && { count }),
    })
  }
  const bottom = layout.nameY + NAME_H
  const header = bottom - nameHeight(scale) / (2 * scale)
  const rails = new Map<number, { y: number; notes: Sticky[] }[]>()
  for (const box of boxes) {
    if (!box.notes?.length) continue
    const groups = rails.get(box.column) ?? []
    const y = box.y + box.h / 2
    // Side-by-side outcomes share a rail. Keep their badges from covering each other.
    const near = groups.find((group) => Math.abs(group.y - y) * scale < step)
    if (near) near.notes.push(...box.notes)
    else groups.push({ y, notes: [...box.notes] })
    rails.set(box.column, groups)
  }
  for (const col of layout.columns) {
    if (!col.notes?.[0]) continue
    const left = col.notes[0].x
    if (col.slice.notes) {
      const { noteX, noteRoom } = headerBadges(col, scale)
      if (noteX !== undefined)
        row(
          col.notes.slice(0, col.slice.notes.length),
          col.x + col.w / 2 + noteX / scale,
          header,
          noteRoom,
        )
    }
    for (const { y, notes } of rails.get(col.index) ?? []) row(notes, left, y, NOTE_W * scale)
  }
  const band = bottom - (nameHeight(scale) + CHAPTER_H + BAND_GAP) / scale
  for (const chapter of layout.chapters) {
    if (chapter.notes?.length)
      row(chapter.notes, chapter.x, band - (SUMMARY_PAD + MARK_R) / scale, chapter.w * scale)
  }
  return badges
}

/** Keep wayfinding labels at their natural size until zoom exceeds 100%.
 * Detail cards and their bounding boxes still scale together. */
export function labelScales(k: number, cards = cardLevel({ k })) {
  const label = Math.min(1, k)
  const card = cards === "detail" ? 1 : k
  return { label, card }
}

export function zoomLevel(k: number) {
  if (k * CARD_W < MIN_NAME_WIDTH) return "overview"
  // Keep the extra line for slice headings until they reach their natural width.
  if (k < 1) return "names"
  return "detail"
}

// In label coordinates, reserve the check first. Fit as many slice notes
// as the rail allows before the check, keeping the badges inside the outline.
function headerBadges(col: Column, scale: number) {
  const width = (col.w - 2 * SLICE_INSET) * scale
  const overview = zoomLevel(scale) === "overview"
  const inset = overview ? SUMMARY_PAD / 2 : SUMMARY_PAD
  const edge = Math.max(MARK_R, width / 2 - inset)
  const mark = col.mark && width >= 2 * MARK_R
  const markX = edge - MARK_R
  const end = mark ? markX - MARK_R - SUMMARY_PAD : edge
  let noteX: number | undefined
  const rail = col.slice.notes?.length && col.notes?.[0]
  if (rail && end + width / 2 >= 2 * MARK_R) {
    // At overview, use the right side of the rail to keep the ID over the cards.
    const start = overview ? width / 2 - NOTE_W * scale : (rail.x - col.x - col.w / 2) * scale
    noteX = Math.min(start, end - 2 * MARK_R)
  }
  const noteRoom = noteX === undefined ? 0 : Math.min(NOTE_W * scale, end - noteX)
  return { width, mark, markX, noteX, noteRoom, overview, inset }
}

/** Full names label the available header. Compact IDs point to the cards below. */
export function sliceHeader(
  col: Column,
  scale: number,
  outlineRadius: number,
  detail = cardLevel({ k: scale }) === "detail",
  idWidth = 0,
) {
  const { width, mark, markX, noteX, overview, inset } = headerBadges(col, scale)
  const left = -width / 2 + (overview ? inset : Math.max(inset, PAD * scale))
  const right = Math.min(
    -left,
    mark ? markX - MARK_R - inset : Infinity,
    !detail && noteX !== undefined ? noteX - inset : Infinity,
  )
  // Only move an identifier off its card axis when a badge would cover it.
  const cardX = ((col.cardsW - col.w) * scale) / 2
  const room = Math.max(0, overview ? Math.min(right - left, 2 * (cardX - left)) : right - left)
  const textX = overview ? Math.min(cardX, right - idWidth / 2) : (left + right) / 2
  return {
    width,
    // The label cancels canvas zoom. Its background still follows the slice outline.
    radius: Math.min(outlineRadius * scale, width / 2),
    textX,
    mark,
    markX,
    room,
  }
}

/** Keep the heading inside the visible part of its rule when a chapter scrolls under the lane names. */
export function chapterBand(
  { title, x, w }: Chapter,
  scale: number,
  measure: Measure,
  id = "",
  left = 0,
  right = Infinity,
) {
  const start = Math.max(left, x * scale)
  const end = Math.min(right, (x + w) * scale)
  const room = Math.max(0, end - start - 2 * SUMMARY_PAD)
  const band = { title, x: start + SUMMARY_PAD, room }
  for (const font of ["chapter", "summary"] as const) {
    if (measure(title, font) <= room) return { ...band, font, text: title, inset: 0 }
  }
  const inset = (room - measure(id, "summary")) / 2
  return { ...band, text: id, inset, font: id && inset >= 0 ? ("summary" as const) : null }
}

/** Reserve a readable gutter even when the board is very small. */
export const gutter = (k: number) => Math.max(104, LABEL_W * k)
export const nameHeight = (k: number) => (zoomLevel(k) === "names" ? 48 : NAME_H)

export interface View {
  x: number
  y: number
  k: number
  /** A slice may need a smaller scale than usual to show its full height. */
  detailFrom?: number
  /** Fraction of unused lane space reclaimed during a slice transition. */
  focus?: number
  /** Spare screen height allocated to lane labels and return paths in Fit. */
  spread?: number
}

// Show fields and icons together once the shortest card has room for two
// summary lines. A focused slice keeps its full content even below that scale.
export function cardLevel({ k, detailFrom }: Pick<View, "k" | "detailFrom">) {
  if (COMPACT_H * k >= 2 * SUMMARY_LINE || (detailFrom !== undefined && k >= detailFrom))
    return "detail"
  return zoomLevel(k)
}

type Viewport = { w: number; h: number }

/** Keep the same point under the reader's eye when both views share an anchor.
 * A pan between slices never needs to zoom out and hide their fields. */
export function cameraMove(from: View, to: View, progress: number): View {
  if (progress <= 0) return from
  if (progress >= 1) return to
  const t = 1 - (1 - progress) ** 3
  const k = from.k + (to.k - from.k) * t
  const spread = (from.spread ?? 0) * (1 - t) + (to.spread ?? 0) * t
  const focus = (from.focus ?? 0) * (1 - t) + (to.focus ?? 0) * t
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    k,
    ...(focus > 0 && { focus }),
    ...(spread > 0 && { spread }),
    ...(cardLevel(from) === "detail" && cardLevel(to) === "detail" && { detailFrom: k }),
  }
}

/** All immediate neighbors and bends contribute to the frame. */
function connectionFrame(layout: Layout, card: Box) {
  const edges = layout.edges.filter((edge) => touches(edge, card.id))
  if (!edges.length) return
  const ids = new Set(edges.flatMap((e) => [e.from, e.to]))
  const cards = layout.boxes.filter((b) => ids.has(b.id))
  const points = edges.flatMap((e) => e.points)
  const xs = [...cards.flatMap((b) => [b.x, b.x + b.w]), ...points.map((p) => p[0])]
  const ys = [...cards.flatMap((b) => [b.y, b.y + b.h]), ...points.map((p) => p[1])]
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { cards, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

function readable(box: Box, k: number, measure: Measure) {
  if (k * box.w < MIN_NAME_WIDTH) return false
  const title = cardLevel({ k }) === "detail" ? box.title : summaryTitle(box, k, measure).title
  return !title.at(-1)?.endsWith("…")
}

// Translate cards, their notes and the ends of every route together. Only
// allocated tracks can move independently of their source card.
function project(layout: Layout, move: (y: number, track?: number) => number): Layout {
  return {
    ...layout,
    height: move(layout.height),
    rows: layout.rows.map((r) => ({ ...r, y: move(r.y), h: move(r.y + r.h) - move(r.y) })),
    boxes: layout.boxes.map((b) => ({ ...b, y: move(b.y) })),
    columns: layout.columns.map((c) =>
      c.notes ? { ...c, notes: c.notes.map((n) => ({ ...n, y: move(n.y) })) } : c,
    ),
    edges: layout.edges.map((e) => ({
      ...e,
      points: e.points.map(
        ([x, y], i): Pt => [x, move(y, i === 1 || i === 2 ? e.track : undefined)],
      ),
    })),
  }
}

// Reserve room for a lane name and one pointer target per track. Scale all
// additions together when the viewport cannot accommodate the full request.
function laneSpace(layout: Layout, k: number, available: number) {
  const target = layout.routeTarget / k
  const gap = Math.max(0, target - LINE_SPACING)
  let total = 0
  const lanes = layout.rows.map((row) => {
    const tracks = row.tracks ?? 0
    const content = row.h - tracks * LINE_SPACING
    const padding = Math.max(2 * gap, ((row.sidePorts ?? 0) - 1) * gap, NAME_H / k - content)
    const before = total
    total += padding + tracks * gap
    return { row, before, padding, after: total }
  })
  const height = Math.min(available, total * k)
  const fraction = total ? height / (total * k) : 0
  const move = (y: number, track?: number) => {
    const lane = lanes.find(({ row }) => y >= row.y && y < row.y + row.h)
    if (!lane) return y >= layout.height - LANE_PAD ? y + fraction * total : y
    const { row, before, padding, after } = lane
    const offset = track ? after - track * gap : before + (y === row.y ? 0 : padding / 2)
    return y + fraction * offset
  }
  return { height, move, spacing: LINE_SPACING + fraction * gap }
}

/** Keep the card or track under the pointer as spare space shrinks on zoom-in. */
export function zoomAt(layout: Layout, view: View, k: number, px: number, py: number): View {
  const x = px - (px - view.x) * (k / view.k)
  let at = (py - view.y) / view.k
  if (view.spread) {
    const before = laneSpace(layout, view.k, view.spread)
    const after = laneSpace(layout, k, view.spread)
    const lane = layout.rows.find(
      (row) => at >= before.move(row.y) && at < before.move(row.y + row.h),
    )
    if (lane) {
      const bottom = lane.y + lane.h
      const depth = (before.move(bottom) - at) / before.spacing
      if (lane.tracks && depth <= lane.tracks + 0.5) {
        at = after.move(bottom) - depth * after.spacing
      } else {
        const top = lane.y + LANE_PAD
        at += after.move(top) - before.move(top)
      }
    } else if (at >= before.move(layout.height - LANE_PAD)) {
      at += after.move(layout.height) - before.move(layout.height)
    }
  }
  return { ...view, x, y: py - at * k, k }
}

// Fit spreads the side exits by the same amount as the tracks below them.
// Grow around the center to preserve the zoom anchor.
function spreadExits(layout: Layout, inset: number) {
  const boxes = layout.boxes.map((box) => {
    if (!box.sidePorts || box.sidePorts < 2) return box
    const h = portSpan(box.sidePorts, layout.trackSpacing, Math.max(FAN, inset))
    return h > box.h ? { ...box, y: box.y - (h - box.h) / 2, h } : box
  })
  return { ...layout, boxes, edges: reattach(layout, boxes) }
}

export function layoutForView(
  layout: Layout,
  view: View,
  width: number,
  cornerInset = FAN,
): Layout {
  if (view.spread) {
    const space = laneSpace(layout, view.k, view.spread)
    if (space.height) {
      layout = project(layout, space.move)
      layout.trackSpacing = space.spacing
      if (layout.rows.some((row) => (row.sidePorts ?? 0) > 1))
        layout = spreadExits(layout, cornerInset)
    }
  }
  if (!view.focus || !width) return layout
  // Reclaim empty strips in a focused slice. Restore space for an approaching
  // card by one unit per unit of pan before it enters the window.
  const left = (gutter(view.k) - view.x) / view.k
  const right = (width - view.x) / view.k
  const distance = (x: number, w: number) => Math.floor(Math.max(0, left - x - w, x - right))
  const strips = layout.rows.map((row) => ({
    top: row.y + LANE_PAD + SUMMARY_LINE,
    bottom: row.y + row.h - LANE_PAD,
  }))
  const lane = (y: number) => strips[layout.rows.findIndex((r) => y >= r.y && y < r.y + r.h)]
  const reserve = ({ x, y, h }: Pick<Rect, "x" | "y" | "h">, w: number) => {
    const strip = lane(y)
    if (strip) strip.top = Math.max(strip.top, y + h - distance(x, w))
  }
  for (const b of layout.boxes) reserve(b, b.w)
  for (const col of layout.columns) for (const n of col.notes ?? []) reserve(n, NOTE_W)
  for (const edge of layout.edges) {
    if (edge.sideOffset !== undefined) continue
    for (const [[x, y], [end, next]] of runs(edge.points)) {
      if (y !== next) continue
      const strip = lane(y)
      if (!strip) continue
      const away = distance(Math.min(x, end), Math.abs(end - x))
      strip.bottom = Math.min(strip.bottom, y - TURN_CLEARANCE + away)
    }
  }

  const focus = view.focus
  const lift = (y: number) =>
    y - focus * strips.reduce((sum, s) => sum + Math.max(0, Math.min(y, s.bottom) - s.top), 0)
  return project(layout, lift)
}

/** Fit measures the original board before distributing spare height. */
export function fitTo(
  layout: Layout,
  scope: Scope | null,
  viewport: Viewport,
  measure: Measure,
): View | undefined {
  const normal = frame(layout, scope, viewport, measure)
  if (!normal || !isSlice(scope) || boxOf(layout, scope)) return normal
  const column = layout.columns[scope.column]
  if (!column || !viewport.w || !viewport.h) return normal
  // Start close and widen the window until every card it admits fits vertically.
  // Each pass can only restore space, in whole board units.
  const center = column.x + column.w / 2
  let k = MAX_ZOOM
  for (;;) {
    const x = (viewport.w + gutter(k)) / 2 - k * center
    const local = layoutForView(layout, { x, y: 0, k, focus: 1 }, viewport.w)
    const next = frame(local, scope, viewport, measure, COL_W - PAD_X)
    if (!next || next.k <= normal.k) return normal
    if (next.k >= k) return { ...next, focus: 1 }
    k = next.k
  }
}

/** Centre the selection, leaving room on the left for pinned lane labels.
 * The whole board already includes them and starts at most at actual size. */
function frame(
  layout: Layout,
  scope: Scope | null,
  viewport: Viewport,
  measure: Measure,
  neighbor = 0,
): View | undefined {
  const b = scope ? bounds(layout, scope) : { x: 0, y: 0, w: layout.width, h: layout.height }
  if (!b) return undefined
  const margin = Math.min(FIT_MARGIN, viewport.w / 4, viewport.h / 4)
  const width = viewport.w - 2 * margin
  const height = viewport.h - 2 * margin
  // Full model bounds already include the lane names. A selection needs
  // space to their right, even when the labels have stopped shrinking.
  const widthFit = (w: number) =>
    Math.min(width / (w + LABEL_W), Math.max(width / 2, width - gutter(0)) / Math.max(1, w))
  const content = scope ? b.w + 2 * neighbor : b.w - LABEL_W
  const k = Math.min(scope ? MAX_ZOOM : 1, height / b.h, widthFit(content))

  const card = boxOf(layout, scope)
  const frame = card && connectionFrame(layout, card)
  if (frame) {
    const scale = Math.min(1, widthFit(frame.w), height / frame.h)
    if (frame.cards.every((box) => readable(box, scale, measure))) {
      return {
        x: (viewport.w + gutter(scale)) / 2 - scale * (frame.x + frame.w / 2),
        y: viewport.h / 2 - scale * (frame.y + frame.h / 2),
        k: scale,
      }
    }
  }
  // A distant connection must never make the selected card unreadable.
  if (card && zoomLevel(k) !== "detail") {
    const scale = Math.min(1, widthFit(card.w), height / card.h)
    return {
      x: (viewport.w + gutter(scale)) / 2 - scale * (card.x + card.w / 2),
      y: viewport.h / 2 - scale * (card.y + card.h / 2),
      k: scale,
    }
  }

  // The heading is anchored to the first lane. Allow it to grow upwards.
  const band = scope && "column" in scope ? 0 : CHAPTER_H + BAND_GAP
  const header = band + nameHeight(k)
  const drawing = b.h - band - NAME_H
  const scale =
    zoomLevel(k) === "detail"
      ? k
      : Math.min(k, Math.max(height / 2, height - header) / Math.max(1, drawing))
  const extra =
    zoomLevel(scale) === "detail" ? 0 : band + nameHeight(scale) - (band + NAME_H) * scale
  const spare = height - extra - scale * b.h
  const spread = !scope && spare > 0 && scale < 1 ? laneSpace(layout, scale, spare).height : 0
  const centered = (viewport.w + (scope ? gutter(scale) : 0)) / 2 - scale * (b.x + b.w / 2)
  const left = scope ? b.x : LABEL_W
  return {
    x: Math.max(centered, margin + gutter(scale) - scale * left),
    y: (viewport.h + extra - spread) / 2 - scale * (b.y + b.h / 2),
    ...(spread > 0 && { spread }),
    k: scale,
    ...(isSlice(scope) && { detailFrom: scale }),
  }
}

/** Keep incoming events' lanes legible even when their cards are offscreen. */
export function usedLanes(layout: Layout, scope: Scope): Set<string> {
  const { cards, streams } = scoped(layout, scope)
  return new Set(
    layout.rows
      .filter((r) => streams.has(r) || cards.some((b) => b.y >= r.y && b.y < r.y + r.h))
      .map((r) => r.id),
  )
}

/**
 * Who acts in a slice, as words: who sees it, or the machine of ours that runs it. A translation is
 * run by one of ours, from the External System its event comes from.
 */
export function actorOf(model: Board, s: BoardSlice): { actor: string; from?: string } {
  const name = (id: string) =>
    model.actors.find((a) => a.id === id)?.name ?? (id === "system" ? "System" : undefined)
  const named = (ids: string[]) =>
    ids
      .flatMap((id) => {
        const found = name(id)
        return found === undefined ? [] : [words(found)]
      })
      .join(", ")
  if (s.external_event) return { actor: named([s.runner ?? "system"]), from: named([s.actor]) }
  return { actor: named(s.actors ?? [s.actor]) }
}

/** The service method a slice is served by, `Service/Method`; one with no `.service()` has none. */
export const served = (s: BoardSlice): string | undefined =>
  s.ui?.includes("/") ? s.ui : undefined

/** The strongest of the messages: an error, else a warning, else none. */
export function markOf(messages: readonly Message[]): Mark | undefined {
  if (messages.some((m) => m.kind === "error")) return "error"
  return messages.length > 0 ? "warning" : undefined
}

/**
 * The messages under the element each is about, with its kind as drawn: errors first, then the
 * order given. A message about no element, or one not drawn, has no kind.
 */
export function grouped(
  messages: readonly Message[],
  boxes: readonly Box[],
): { element: string; kind?: Kind; messages: Message[] }[] {
  const rank = (m: Message) => (m.kind === "error" ? 0 : 1)
  const groups = new Map<string, Message[]>()
  for (const m of [...messages].sort((a, b) => rank(a) - rank(b)))
    groups.set(m.element, [...(groups.get(m.element) ?? []), m])
  return [...groups].map(([element, messages]) => {
    // An automation is named after its slice, so a declaration of that name is what is meant.
    const named = boxes.filter((b) => b.name === element)
    const kind = (named.find((b) => b.kind !== "automation") ?? named[0])?.kind
    return { element, ...(kind && { kind }), messages }
  })
}

/**
 * A message's problem: its sentence, `Element: problem. Fix.`, after where it is and up to the fix,
 * less the name its group or slice heading shows; cut where its fields are named so they can be set
 * apart.
 */
export function wording(m: Message): { text: string; field?: true }[] {
  const sentence = m.message.replace(/^.*? {2}/, "")
  const said = sentence.match(/^(.*?)\.(?: |$)/)?.[1] ?? sentence
  const problem = m.element !== "" || m.slice ? said.replace(/^[^:]*: /, "") : said
  const fields = m.fields ?? []
  if (fields.length === 0) return [{ text: problem }]
  const at = new RegExp(`\\b(${fields.join("|")})\\b`)
  return problem
    .split(at)
    .filter((text) => text !== "")
    .map((text) => (fields.includes(text) ? { text, field: true } : { text }))
}

/**
 * Where E (errors) or W (warnings) goes from `at`: the next slice with one of that kind, or with -1 the
 * one before, wrapping. The model's own come first.
 */
export function nextMark(
  layout: Layout,
  kind: "error" | "warning",
  at: number | "model" | null,
  delta: 1 | -1,
): number | "model" | undefined {
  const MODEL = -1
  const has = (messages: readonly Message[]) => messages.some((m) => m.kind === kind)
  const stops = [
    ...(has(layout.model.messages) ? [MODEL] : []),
    ...layout.columns.filter((c) => has(c.messages)).map((c) => c.index),
  ]
  const here = at === "model" ? MODEL : (at ?? (delta > 0 ? -Infinity : Infinity))
  const stop =
    delta > 0
      ? (stops.find((s) => s > here) ?? stops[0])
      : (stops.findLast((s) => s < here) ?? stops.at(-1))
  return stop === MODEL ? "model" : stop
}
