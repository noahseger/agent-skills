// Write Slice: m.slice() and its steps, .spec() among them. What it rejects is in one slice; only a
// view built twice and a method used twice also read the slices before it. The compiler refuses
// most of these as they are typed; these are what `em json` and `em proto`, which run no compiler,
// are told, and what the compiler cannot see.
import {
  type DeclData,
  error,
  filled,
  flows,
  heading,
  heard,
  type Located,
  lead,
  type Message,
  optional,
  origin,
  recorded,
  type SliceData,
  taken,
  warning,
} from "../../types.ts"
import type { SliceWritten } from "../events.ts"

/**
 * Everything wrong with one slice. `external` holds the events of systems we do not own, as their
 * Declared says. An example in the wrong clause throws, so the model doesn't load.
 */
export function rejections(at: Located, external: ReadonlySet<DeclData>): Message[] {
  misplacedExample(at)
  return [
    ...stepFailed(at),
    ...unfinished(at, external),
    ...mappingThrew(at),
    ...noSource(at, external),
    ...neverRecorded(at, external),
    ...missingKey(at),
    ...unstored(at, external),
    ...missingSpecification(at),
    ...unseenScreen(at),
    ...specFailed(at),
    ...computedInMapping(at),
  ]
}

/**
 * A view is built by one slice, so its columns are checked where they are written. A later slice of
 * it is left out, so nothing else is said about it.
 */
export function builtTwice(written: readonly SliceWritten[]): Message[] {
  const built = new Set<DeclData>()
  return written.flatMap(({ slice: { view } }) => {
    if (!view) return []
    if (!built.has(view)) {
      built.add(view)
      return []
    }
    const name = view.name ?? ""
    return [
      error({
        message: `${name}: built by two slices. Move the second's events and specifications into the first.`,
        element: name,
      }),
    ]
  })
}

/** A slice is in one chapter; of several, it is drawn in the first. */
export function joinsTwoChapters(slice: SliceData): Message[] {
  const names = [...new Set(slice.chapters.map((c) => c.name))].filter((n) => n !== undefined)
  if (names.length < 2) return []
  return [
    error({
      message: `${heading(slice) ?? "A slice"}: joins ${names.join(" and ")}. Keep one .chapter().`,
      element: "",
      slice: slice.id ?? "",
    }),
  ]
}

/** A call that threw is drawn as no call, and what it threw is an error. */
function stepFailed({ slice, where }: Located): Message[] {
  return (slice.failed ?? []).map(({ element, message }) =>
    error({ message: `${where}  ${message}`, element, slice: slice.id ?? "" }),
  )
}

/**
 * What a slice still being written lacks: the compiler allows it, so the slice is drawn as far as it
 * goes. What a command takes in, or a view shows, has nowhere to go or no source: wrong, not
 * unfinished. The compiler refuses a method with no name too; without one, proto would write an rpc
 * with none.
 */
function unfinished(at: Located, external: ReadonlySet<DeclData>): Message[] {
  const { slice, where } = at
  const { command, trigger, polls, view, events, service } = slice
  const from = trigger ?? polls
  const out: Message[] = []
  const lacks = (problem: string, fix: string) =>
    out.push(
      warning({ message: `${where}: ${problem}. ${fix}`, element: "", slice: slice.id ?? "" }),
    )
  if (!command && !from && !view)
    lacks("empty", "Start it with .command(), .view(), .automation() or .translation().")
  else if (from && !command)
    lacks(
      "no command",
      `Add .command() after .${external.has(from) ? "translation" : "automation"}(d.${from.name}).`,
    )
  else if (events.length === 0)
    out.push(
      error({
        message: `${where}: no event. Add .event() after ${command ? `.command(d.${command.decl.name})` : `.view(d.${view?.name})`}.`,
        element: "",
        slice: slice.id ?? "",
      }),
    )
  if (view && service && service.method === undefined)
    out.push(
      error({
        message: `${lead(view.name, at)}: method has no name. Write .service(d.${service.service.name}, "List${view.name}").`,
        element: view.name ?? "",
        slice: slice.id ?? "",
      }),
    )
  return out
}

/**
 * A mapping that threw is drawn as no mapping, and what it threw is an error. `m.generate()` given
 * what is not a field says so itself.
 */
function mappingThrew(at: Located): Message[] {
  return [...flows(at.slice), ...at.slice.reads].flatMap(({ decl, threw }) => {
    if (threw === undefined) return []
    return [
      error({
        message: `${lead(decl.name, at)}: ${threw.startsWith("m.generate()") ? `generated from something that isn't a field. ${threw}` : `mapping failed. It threw: ${threw}`}`,
        element: decl.name ?? "",
        slice: at.slice.id ?? "",
      }),
    ]
  })
}

/** Every field has a source. An optional field may go unfilled here, if another slice fills it. */
function noSource({ slice, where }: Located, external: ReadonlySet<DeclData>): Message[] {
  const unsourced = (target: DeclData, sources: string[], fix: (field: string) => string) => {
    const name = target.name ?? ""
    return Object.keys(target.fields)
      .filter((field) => !sources.includes(field))
      .map((field) =>
        error({
          message: `${where}  ${name}: ${field} has no source. ${fix(field)}`,
          element: name,
          slice: slice.id ?? "",
          fields: [field],
        }),
      )
  }
  const { command, view } = slice
  return [
    ...(command && (slice.trigger || slice.polls)
      ? unsourced(
          command.decl,
          [...filled(command), ...optional(command.decl)],
          (f) => `Add ${f} to a step before .command(), or set it in the mapping.`,
        )
      : []),
    // An external event's fields come from outside, and an event of ours can keep them. Recording
    // sets its timestamp.
    ...(command
      ? slice.events
          .filter((f) => !external.has(f.decl))
          .flatMap((flow) =>
            unsourced(
              flow.decl,
              [...filled(flow), ...optional(flow.decl), "timestamp"],
              (f) => `Add ${f} to a step before .event(), or set it in the mapping.`,
            ),
          )
      : []),
    ...(view
      ? unsourced(
          view,
          slice.events.flatMap(filled),
          (f) => `Add .event() with an event that carries ${f}, or set it in a mapping.`,
        )
      : []),
  ]
}

/**
 * A command field no event records is information the system takes in and loses. It reaches an
 * event by name, by a mapping or as what a generated value is made from; generating from the whole
 * command uses every field, and so does a query after it that filters by one.
 */
function neverRecorded(
  { slice, where, line }: Located,
  external: ReadonlySet<DeclData>,
): Message[] {
  const { command, events } = slice
  if (!command || events.length === 0) return []
  const recorded = events.flatMap((e) => taken(e, command.decl))
  // A query after the command filters by its fields, which uses them.
  for (const read of slice.reads.slice(slice.beforeCommand))
    for (const s of Object.values(read.mapping))
      if ("from" in s && origin(read, s) === command.decl) recorded.push(s.from)
  const name = command.decl.name ?? ""
  const names = (theirs: boolean) =>
    events.flatMap((e) => (external.has(e.decl) === theirs ? [e.decl.name] : [])).join(" or ")
  const [ours, calls] = [names(false), names(true)]
  // A call's external event is the whole exchange. Without one, a field to keep out of our events
  // goes to a system that keeps it.
  const fix = calls
    ? `An external event is what its call sends and gets back: add it to ${calls}. Or ${ours ? `record it in ${ours}, or ` : ""}remove it.`
    : `Record it in ${ours}, send it in an external event of a system that keeps it, such as a keystore, or remove it.`
  return Object.keys(command.decl.fields)
    .filter((f) => !recorded.includes(f))
    .map((field) =>
      error({
        message: `${line ?? where}  ${name}: ${field} is never recorded. ${fix}`,
        element: name,
        slice: slice.id ?? "",
        fields: [field],
      }),
    )
}

/** An event finds its row by the key columns it carries, so it carries every one. A list's adds a row. */
function missingKey(at: Located): Message[] {
  const { view } = at.slice
  if (!view || view.list || view.keys.length === 0) return []
  return at.slice.events.flatMap((flow) => {
    const carried = filled(flow)
    const missing = view.keys.filter((k) => !carried.includes(k))
    const name = flow.decl.name ?? ""
    if (missing.length === 0) return []
    return [
      error({
        message:
          `${lead(name, at)}: doesn't say which ${view.name} row. ` +
          `Give it ${missing.join(" and ")}, or set ${missing.length > 1 ? "them" : "it"} in its mapping.`,
        element: name,
        slice: at.slice.id ?? "",
      }),
    ]
  })
}

/** External events are not stored, so a view built from one would be empty after a replay. */
function unstored(at: Located, external: ReadonlySet<DeclData>): Message[] {
  const { view } = at.slice
  if (!view) return []
  return at.slice.events.flatMap(({ decl }) =>
    external.has(decl)
      ? [
          error({
            message: `${lead(decl.name, at)}: not stored, so it can't build ${view.name}. Translate it into an event of ours, then project that.`,
            element: decl.name ?? "",
            slice: at.slice.id ?? "",
          }),
        ]
      : [],
  )
}

/**
 * Every event a slice handles or produces is in one of its specifications: a command's events are
 * alternatives, and only a specification says when each happens; an automation's trigger, and a
 * state view's events, are in a given. An automation that polls a view has no trigger event. A
 * state view's specifications say what the screen shows. A slice that records nothing yet still
 * needs a specification; once it does, its events name the clause.
 */
function missingSpecification(at: Located): Message[] {
  const { slice } = at
  const unshown = (decl: DeclData, clause: "given" | "then") =>
    warning({
      message: `${lead(decl.name, at)}: missing specification. Add a .spec whose ${clause} has ${decl.name}(…).`,
      element: decl.name ?? "",
      slice: slice.id ?? "",
    })
  if (slice.view && slice.tests.length === 0) return [unshown(slice.view, "then")]
  if (slice.command && recorded(slice).length === 0 && slice.tests.length === 0)
    return [
      warning({
        message: `${at.where}: missing specification. Add a .spec whose when is ${slice.command.decl.name}(…).`,
        element: "",
        slice: slice.id ?? "",
      }),
    ]
  const inClause = (clause: "given" | "then") =>
    new Set(slice.tests.flatMap((t) => t[clause].flatMap((c) => ("decl" in c ? [c.decl] : []))))
  const given = inClause("given")
  const then = inClause("then")
  return [
    ...heard(slice).flatMap((d) => (given.has(d) ? [] : [unshown(d, "given")])),
    ...recorded(slice).flatMap((d) => (then.has(d) ? [] : [unshown(d, "then")])),
  ]
}

/** A screen is drawn in its actors' lanes. */
function unseenScreen(at: Located): Message[] {
  const { screen, actors, id } = at.slice
  if (!screen || actors.length > 0) return []
  return [
    warning({
      message: `${lead(screen.name, at)}: no one sees it. Add .actor() for who does.`,
      element: screen.name ?? "",
      slice: id ?? "",
    }),
  ]
}

/**
 * A specification illustrates behavior, so assembly does not work out its then from its given:
 * the specification runs, and each value it shows fits its field.
 */
function specFailed({ slice, where }: Located): Message[] {
  return slice.tests.flatMap((t) => [
    ...(t.threw === undefined
      ? []
      : [
          error({
            message: `${where}  "${t.name}": didn't run. It threw: ${t.threw}`,
            element: "",
            slice: slice.id ?? "",
          }),
        ]),
    ...(t.invalid ?? []).map(({ decl, path, message }) => {
      const name = decl.name ?? ""
      return error({
        message: `${where}  ${name}: ${path === "" ? "" : `${path} `}isn't valid in "${t.name}". ${message}`,
        element: name,
        slice: slice.id ?? "",
      })
    }),
  ])
}

/**
 * A mapping copies a field, sets a constant or says what a value is made from. One that computes a
 * value is drawn as generated and is an error: what it computes is the handler's, not the model's. An
 * automation's command makes nothing: it is filled from what is before it.
 */
function computedInMapping({ slice, where }: Located): Message[] {
  const from = slice.trigger ?? slice.polls
  return flows(slice).flatMap(({ decl, mapping }) => {
    const name = decl.name ?? ""
    return Object.entries(mapping).flatMap(([field, s]) => {
      const target = `${where}  ${name}: ${field}`
      if ("built" in s)
        return [
          error({
            message: `${target} is computed in the mapping. Set it to a source field, a t.literal(), or m.generate() with what it is made from.`,
            element: name,
            slice: slice.id ?? "",
          }),
        ]
      if (from && decl === slice.command?.decl && "generate" in s)
        return [
          error({
            message: `${target} has no source: an automation can't generate it. Add ${field} to ${from.name} or a view it queries, or generate it in an event ${name} records.`,
            element: name,
            slice: slice.id ?? "",
          }),
        ]
      return []
    })
  })
}

/**
 * Types cannot count duplicates, so this runs at assembly: each slice, in turn, against the methods
 * of the slices before it. A slice with no service has no method.
 */
export function methodUsedTwice(): (at: Located) => Message[] {
  const claimed = new Map<string, string>()
  return ({ slice, where }) => {
    const name = slice.service?.method ?? slice.command?.decl.name
    if (!slice.service || name === undefined) return []
    const service = slice.service.service.name ?? ""
    const first = claimed.get(`${service}/${name}`)
    if (first === undefined) {
      claimed.set(`${service}/${name}`, where)
      return []
    }
    return [
      error({
        message: `${where}  ${service}: ${name} is used twice, also by ${first}. Name this one with .service(d.${service}, "Name").`,
        element: service,
        slice: slice.id ?? "",
      }),
    ]
  }
}

const KIND_LABEL = {
  event: "an event",
  command: "a command",
  view: "a view",
  actor: "an actor",
  screen: "a screen",
  service: "a service",
  external: "an External System",
}

/**
 * tsc rejects these too, but the CLI does not run tsc, and without this a view in given would be
 * reported as an event no slice records.
 */
function misplacedExample({ slice, where }: Located): void {
  const misplaced = (decl: DeclData, clause: string, why: string) =>
    new Error(`${decl.name} (${where}): in ${clause}, but ${why}`)
  for (const t of slice.tests) {
    for (const g of t.given)
      if (g.decl.kind !== "event")
        throw misplaced(
          g.decl,
          "given",
          `is ${KIND_LABEL[g.decl.kind]}. given lists events that already happened.`,
        )
    if (t.when && t.when.decl.kind !== "command")
      throw misplaced(
        t.when.decl,
        "when",
        `is ${KIND_LABEL[t.when.decl.kind]}. when is this slice's command.`,
      )
    for (const c of slice.view ? t.then : [])
      if ("decl" in c && c.decl !== slice.view)
        throw misplaced(
          c.decl,
          "then",
          `is not what this view shows. then lists rows of ${slice.view?.name}.`,
        )
    for (const c of slice.command ? t.then : [])
      if ("decl" in c && c.decl.kind !== "event")
        throw misplaced(
          c.decl,
          "then",
          `is ${KIND_LABEL[c.decl.kind]}. then lists the events that result; reject says why the command is refused.`,
        )
  }
}
