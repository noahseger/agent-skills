// The model view's rules: what no one call shows, only every slice and declaration together.
import {
  type DeclData,
  error,
  filled,
  heard,
  type Located,
  lead,
  type Message,
  optional,
  recorded,
  warning,
} from "../../types.ts"
import type { ModelView } from "./view.ts"

/** What is wrong between slices. */
export function problems(model: ModelView): Message[] {
  return [...optionalUnfilled(model), ...unconnected(model)]
}

/** What the model has yet to say, but for what the messages `said` about a slice already have. */
export function unfinished(model: ModelView, said: readonly Message[]): Message[] {
  return [
    ...emptyChapters(model),
    ...emptyStreams(model),
    ...eventsWithoutStream(model),
    ...unusedDeclarations(model, said),
  ]
}

/**
 * An optional field one slice leaves unfilled needs another to fill it. An actor fills its own
 * command, and an external event's fields come from outside.
 */
function optionalUnfilled({ slices, external }: ModelView): Message[] {
  const fills = new Map<DeclData, Set<string>>()
  const add = (decl: DeclData, fields: string[]) =>
    fills.set(decl, new Set([...(fills.get(decl) ?? []), ...fields]))
  for (const { slice } of slices) {
    const { command } = slice
    if (!command) continue
    const automated = slice.trigger || slice.polls
    add(command.decl, automated ? filled(command) : Object.keys(command.decl.fields))
    for (const flow of slice.events)
      add(flow.decl, external.has(flow.decl) ? optional(flow.decl) : filled(flow))
  }
  return [...fills].flatMap(([decl, fields]) => {
    const name = decl.name ?? ""
    const to = decl.kind === "command" ? "what issues" : "a command that records"
    return optional(decl)
      .filter((f) => !fields.has(f))
      .map((field) =>
        error({
          message: `${name}: ${field} has no source. No slice fills it: add ${field} to ${to} ${name}, or set it in a mapping.`,
          element: name,
        }),
      )
  })
}

/** Anything produced and never used, or used and never produced. */
function unconnected({ slices, external }: ModelView): Message[] {
  // The slices that record an event, those that react to it, and those whose specifications
  // assume it happened.
  const recording = new Map<DeclData, Set<Located>>()
  const reacting = new Map<DeclData, Set<Located>>()
  const assuming = new Map<DeclData, Set<Located>>()
  const add = (to: Map<DeclData, Set<Located>>, e: DeclData, at: Located) =>
    to.set(e, (to.get(e) ?? new Set()).add(at))
  const read = new Set<DeclData>()
  const built = new Set<DeclData>()
  for (const at of slices) {
    const { slice } = at
    for (const e of recorded(slice)) add(recording, e, at)
    for (const e of heard(slice)) add(reacting, e, at)
    for (const t of slice.tests) for (const g of t.given) add(assuming, g.decl, at)
    // A state view someone sees, or that serves a method, is read there.
    if (slice.view && (slice.actors.length > 0 || slice.service)) read.add(slice.view)
    if (slice.view) built.add(slice.view)
    for (const r of [...slice.reads.map((q) => q.decl), slice.polls]) if (r) read.add(r)
  }
  const consumed = new Set([...reacting.keys(), ...assuming.keys()])
  /** `where, …  Name`. */
  const found = (name: string, at: Located[]) => `${at.map((a) => a.where).join(", ")}  ${name}`
  const perSlice = slices.flatMap((at) => {
    const { slice } = at
    const unused = (d: DeclData, message: string) =>
      warning({ message, element: d.name ?? "", slice: slice.id ?? "" })
    // An external event we produce is published, and needs no reader of ours. One line per event,
    // at the first slice that records it.
    const events = recorded(slice).flatMap((e) => {
      const by = [...(recording.get(e) ?? [])]
      return !external.has(e) && !consumed.has(e) && by[0]?.slice === slice
        ? [
            unused(
              e,
              `${found(e.name ?? "", by)}: unused. Add .automation(d.${e.name}), or .event(d.${e.name}) to a state view.`,
            ),
          ]
        : []
    })
    const { view } = slice
    const views =
      view && !read.has(view)
        ? [
            unused(
              view,
              `${lead(view.name, at)}: unused. Add .actor(), .query(d.${view.name}, …) or .automation(d.${view.name}).`,
            ),
          ]
        : []
    const unbuilt = [...slice.reads.map((q) => q.decl), slice.polls].flatMap((r) =>
      r && !built.has(r)
        ? [
            error({
              message: `${lead(r.name, at)}: nothing builds it. Add a state view: m.slice().view(d.${r.name}).event(d.Event).`,
              element: r.name ?? "",
              slice: slice.id ?? "",
            }),
          ]
        : [],
    )
    return [...events, ...views, ...unbuilt]
  })
  // One line per event something reads, at the slices that react to it, or else at those that
  // assume it. Data something reads and nothing records has no source, an error; an event nothing
  // reads is storming. An external event comes from outside, and only a translation uses it; a
  // given does not, so one nothing translates is unfinished.
  const unsupplied = [...consumed].flatMap((e) => {
    if (recording.has(e) || (external.has(e) && reacting.has(e))) return []
    const at = [...(reacting.get(e) ?? assuming.get(e) ?? [])]
    const name = e.name ?? ""
    const slice = at[0]?.slice.id ?? ""
    return [
      external.has(e)
        ? warning({
            message: `${found(name, at)}: nothing translates it. Add .translation(d.${name}).`,
            element: name,
            slice,
          })
        : error({
            message: `${found(name, at)}: nothing records it. Add .event(d.${name}) to the slice that causes it.`,
            element: name,
            slice,
          }),
    ]
  })
  return [...perSlice, ...unsupplied]
}

function emptyChapters({ chapters }: ModelView): Message[] {
  return chapters
    .filter((c) => c.slices.length === 0)
    .map(({ name }) =>
      warning({ message: `${name}: no slices. Add .chapter(d.${name}) to one.`, element: "" }),
    )
}

function emptyStreams({ streams }: ModelView): Message[] {
  return [...streams]
    .filter(([, members]) => members.length === 0)
    .map(([name]) =>
      warning({ message: `${name}: no events. Add .stream(d.${name}) to one.`, element: name }),
    )
}

/** Otherwise it is drawn in the first stream's lane, which says something nobody wrote. */
function eventsWithoutStream({ streams, declared, clashed, external }: ModelView): Message[] {
  if (streams.size === 0) return []
  const members = new Set([...streams.values()].flat())
  return declared
    .filter((d) => d.kind === "event" && !external.has(d) && !members.has(d) && !clashed.has(d))
    .map((d) =>
      warning({
        message: `${d.name}: no stream. Add .stream() where it's declared, with the stream it belongs to.`,
        element: d.name ?? "",
      }),
    )
}

/**
 * A declaration no slice uses yet is storming, drawn in declaration order: unfinished, not wrong. A
 * slice that assumes or reacts to it has already said what is missing.
 */
function unusedDeclarations({ loose, external }: ModelView, said: readonly Message[]): Message[] {
  return loose.flatMap((d) => {
    const name = d.name ?? ""
    if (said.some((m) => m.element === name && m.slice !== undefined)) return []
    const gap =
      d.kind === "event" && external.has(d)
        ? `nothing translates it. Add m.slice().translation(d.${name}).`
        : d.kind === "event"
          ? `nothing records it. Add .event(d.${name}) to the slice that causes it.`
          : d.kind === "command"
            ? `nothing sends it. Add m.slice().command(d.${name}) with the event it records.`
            : d.kind === "view"
              ? `nothing builds it. Add m.slice().view(d.${name}).event(d.Event).`
              : undefined
    return gap ? [warning({ message: `${name}: ${gap}`, element: name })] : []
  })
}
