// Everything a model is written with: `m` declares and writes slices, `d` names, `t` builds fields.
// The `__` members exist only for the compiler; assembly reads `META`.
import { createHash } from "node:crypto"
import { relative } from "node:path"
import { z } from "zod"

import {
  type AnyField,
  type Field,
  type Fields,
  isKey,
  type List,
  type Row,
  t,
  type Value,
} from "./t.ts"
import {
  type ActorData,
  type ChapterData,
  type Context,
  type DeclData,
  DRAFTS,
  type ExampleData,
  type Exported,
  type ExternalData,
  type Flow,
  type Kind,
  type MapFn,
  META,
  type ModelData,
  type Note,
  type NoteKind,
  REGISTRY,
  resolve,
  type Fields as Schemas,
  type ScreenData,
  type ServiceData,
  type SliceData,
  type StreamData,
  type TestData,
  WRITTEN,
  type Written,
} from "./types.ts"

export type { Field, Fields } from "./t.ts"
export { t }

/** A value in a specification: itself or `m.generate()`, at any depth. */
type Given<T> =
  | Generated
  | (T extends readonly (infer E)[]
      ? readonly Given<E>[]
      : T extends object
        ? { [K in keyof T]: Given<T[K]> }
        : T)
type Infer<F extends Fields> = { [P in keyof F]: Given<Value<F[P]>> }
type OneOrMany<T> = T | readonly T[]

/** The fields that must have a value: an optional one may go unfilled in a slice, if another fills it. */
type Needed<T extends Fields> = {
  [K in keyof T]: undefined extends Value<T[K]> ? never : K
}[keyof T]

/**
 * What a target field takes: a field of a string format takes only that format, and any other a
 * field with its values.
 */
type Fit<T extends AnyField> = string extends T["__format"]
  ? { readonly __value: T["__value"] }
  : { readonly __value: T["__value"]; readonly __format: T["__format"] }

/** A field as it flows once set: an optional one's values without undefined. */
type WhenSet<F extends AnyField> = {
  readonly __value: Exclude<F["__value"], undefined>
  readonly __format: F["__format"]
}

/**
 * A mapping's result: for each target field, a field before the step, a `t.literal()` or
 * `m.generate()`. It must set the fields in `Set`. One object type, so a result with no target
 * field is refused.
 */
type Out<T extends Fields, Set extends keyof T = never> = {
  [K in keyof (Partial<T> & Pick<T, Set>)]: Fit<T[K]> | Generated
}

/**
 * The fields that would flow by name from `S` but do not fit `T`'s. An optional source field flows
 * when it is set. A source not yet inferred has no fields to judge.
 */
type Misfit<S extends Fields, T extends Fields> = string extends keyof S
  ? never
  : {
      [K in keyof T & keyof S]: WhenSet<S[K]> extends Fit<T[K]> ? never : K
    }[keyof T & keyof S] &
      string

// ---------------------------------------------------------------------------
// Declarations
// ---------------------------------------------------------------------------

export interface Example<K extends Kind = Kind, F extends Fields = Fields> {
  readonly [META]: ExampleData
  readonly __kind: K
  readonly __fields: F
}

/** `d.Name`: a declaration by its name. Called with data, it is an example its fields check. */
interface Declaration<N extends string, K extends Kind, F extends Fields> {
  (data: Partial<Infer<F>>): Example<K, F>
  readonly [META]: DeclData
  readonly __name: N
  readonly __kind: K
  readonly __fields: F
}

/** An event: its fields, and when it was recorded, which every event has, so none declares it. */
export interface Event<N extends string = string, F extends Fields = Fields>
  extends Declaration<N, "event", F & { timestamp: Field<string, "datetime"> }> {}
export type Command<N extends string = string, F extends Fields = Fields> = Declaration<
  N,
  "command",
  F
>

/**
 * A view, with its key columns in its fields and whether it is a list, so `.query()` can count the
 * rows it reads.
 */
export interface View<
  N extends string = string,
  F extends Fields = Fields,
  L extends boolean = boolean,
  Q extends Fields = Record<never, never>,
> extends Declaration<N, "view", F> {
  readonly __list: L
  /** What it is read with: the context its first state view gives, so a later one need not repeat it. */
  readonly __context: Q
}

/** An event of a system we do not own. */
export interface ExternalEvent<N extends string = string, F extends Fields = Fields>
  extends Event<N, F> {
  readonly __external: true
}

/** `d.Name` of a person, a role or a machine. */
export interface Actor {
  readonly [META]: ActorData
}

/** A machine of ours, which can run automations and state views. */
export interface SystemActor extends Actor {
  readonly __system: true
}

export interface Service {
  readonly [META]: ServiceData
}

export interface Screen {
  readonly [META]: ScreenData
}

export interface Stream {
  readonly [META]: StreamData
}

export interface External {
  readonly [META]: ExternalData
}

export interface Chapter {
  readonly [META]: ChapterData
}

/**
 * Every declaration by name. `em types` writes its members into the model's `generated/d.d.ts`,
 * from what the model declares.
 */
// biome-ignore lint/suspicious/noEmptyInterface: em types writes the members
export interface Registry {}

/** What a declaration takes after it is declared. A second `.note()` adds another. */
export interface Noted {
  /** A note drawn as a sticky on its card: `kind` is "question", "critical" or, by default, "info". */
  note(text: string, kind?: NoteKind): this
}

export interface EventNoted extends Noted {
  /** Draws the event in the stream's lane. */
  stream(stream: Stream): this
  /** Makes it the event of a system we do not own, drawn in that system's lane. */
  external(system: External): this
}

function noted(notes: Note[] | undefined, text: string, kind: NoteKind = "info"): Note[] {
  return [...(notes ?? []), { text, kind }]
}

/** The first frame outside this file: the model's call. */
function caller(): string {
  const frames = (new Error().stack ?? "").split("\n").slice(1)
  // A frame with a place, so not one such as `Array.map (<anonymous>)`.
  const frame =
    frames.find(
      (f) => !f.includes(import.meta.url) && !f.includes("node:") && /:\d+:\d+\)?$/.test(f),
    ) ?? ""
  return /\(?(\S+:\d+:\d+)\)?$/.exec(frame.trim())?.[1] ?? ""
}

/** Where the model's code that called in here is, as `index.ts:25` from the working directory. */
function writtenAt(): string {
  const [, path = "", line = ""] = /^(?:file:\/\/)?(.*):(\d+):\d+$/.exec(caller()) ?? []
  return `${relative(process.cwd(), decodeURI(path))}:${line}`
}

/** Lanes, systems and headings are one by name, however often declared; anything else is one declaration. */
const SHARED = new Set(["stream", "external", "chapter"])

/** Names `data`, or returns the lane or heading already declared with its name. */
function declare<D extends Exported>(name: string, data: D): D {
  const where = caller()
  const had = REGISTRY.get(name)
  if (had && had.data.kind === data.kind && SHARED.has(data.kind)) return had.data as D
  data.name = name
  const chapter = opened()
  if (chapter && (data.kind === "event" || data.kind === "command" || data.kind === "view"))
    (data as DeclData).chapter = chapter
  if (had) had.also.push({ data, where })
  else REGISTRY.set(name, { data, where, also: [] })
  return data
}

const handles = new Map<string, unknown>()

/**
 * `d.Name`, looked up when assembly reads it, so a slice may name a declaration from a module that
 * runs later. Called with data, it is an example; its fields check it once the specification has
 * filled its generated values.
 */
function handle(name: string): unknown {
  const made = handles.get(name)
  if (made) return made
  const call = (data: Record<string, unknown>) => ({
    get [META](): ExampleData {
      return { decl: resolve(call) as DeclData, data }
    },
  })
  Object.defineProperty(call, "name", { value: name })
  Object.defineProperty(call, META, { get: () => resolve(call) })
  handles.set(name, call)
  return call
}

/** Each declaration by name: `d.ListCreated`. `em types` types it. */
export const d = new Proxy({} as Registry, {
  get: (_, name) => (typeof name === "string" ? handle(name) : undefined),
})

/** What declaring `data` returns: `.note()` adds to its notes. */
function noting(data: { notes?: Note[] }): Noted {
  return {
    note(text, kind) {
      data.notes = noted(data.notes, text, kind)
      return this
    },
  }
}

function decl(name: string, kind: Kind, fields: Fields): [Noted, DeclData] {
  const data = declare(name, { kind, fields: fields as unknown as Schemas, keys: [] } as DeclData)
  return [noting(data), data]
}

/** `F`, or, for a field marked `.key()`, the instruction. */
type Unkeyed<F extends Fields> = {
  [K in keyof F]: F[K] extends { readonly __key: true }
    ? `Only a view's column can be a key, not ${K & string}. Remove .key().`
    : F[K]
}

/** A field set to `m.generate()`. */
type GeneratedIn<F> = { [K in keyof F]-?: F[K] extends Generated ? K : never }[keyof F]

/** The name, or, when a field is set to `m.generate()`, the instruction. */
type Named<F> = [GeneratedIn<F>] extends [never]
  ? string
  : `${GeneratedIn<F> & string}: m.generate() goes in a mapping. Declare it with t., and set it with m.generate() in the slice's mapping.`

/** `F`, or, for a field named `timestamp`, the instruction. */
type Unstamped<F extends Fields> = {
  [K in keyof F]: K extends "timestamp"
    ? "Every event has a timestamp already. Remove the timestamp field."
    : F[K]
}

/** When an event was recorded, in UTC. Every event has it, so none declares it. */
const timestamp = z.iso.datetime().meta({ implicit: true })

/** Something that happened, in the past tense, with its fields, and when it was recorded. */
function event<F extends Fields>(
  name: Named<F>,
  fields: F & Unkeyed<F> & Unstamped<F>,
): EventNoted {
  const [builder, data] = decl(name, "event", { ...fields, timestamp } as Fields)
  return Object.assign(builder, {
    stream(stream: Stream) {
      data.stream = stream
      return builder
    },
    external(system: External) {
      data.system = system
      return builder
    },
  }) as EventNoted
}

/** What an actor wants to happen, with its fields. */
function command<F extends Fields>(name: Named<F>, fields: F & Unkeyed<F>): Noted {
  return decl(name, "command", fields)[0]
}

/**
 * A table built from events, looked up by its fields marked `.key()`. With none it has one row.
 * Given `t.array({ … })`, it is a list: each event adds a row, and a lookup gives every row it
 * matches.
 */
function view<F extends Fields>(name: Named<F>, fields: F | List<F>): Noted {
  const list = "_zod" in fields
  const row = list ? (inner(fields as never) as z.ZodObject | undefined)?.shape : fields
  const [builder, data] = decl(name, "view", (row ?? {}) as Fields)
  data.keys = Object.keys(data.fields).filter((k) => isKey(data.fields[k] as object))
  if (list) data.list = true
  return builder
}

let actors = 0

/** A person; `{ icon: "admin" }` for one with authority; `{ icon: "system" }` for a machine of ours. */
function actor(name: string, options: { icon?: "user" | "admin" | "system" } = {}): Noted {
  return noting(
    declare(name, { kind: "actor", icon: options.icon ?? "user", order: actors++ } as ActorData),
  )
}

/** The API a slice's method is on, and its protobuf package, such as `todo.v1`. */
function service(name: string, pkg: string): Noted {
  return noting(declare(name, { kind: "service", pkg } as ServiceData))
}

/** What an actor sees a slice on. Several slices can share one. */
function screen(name: string): Noted {
  return noting(declare(name, { kind: "screen" } as ScreenData))
}

let streams = 0

/** A lane. An event joins it with `.stream()`. */
function stream(name: string): void {
  declare(name, { kind: "stream", order: streams++ } as StreamData)
}

/** An External System, a system we do not own: a lane its events join with `.external()`. */
function external(name: string): void {
  declare(name, { kind: "external" } as ExternalData)
}

let chapters = 0
let open: ChapterData | undefined

/** The chapter declared last, unless a new assembly has begun since. */
function opened(): ChapterData | undefined {
  return open && REGISTRY.get(open.name ?? "")?.data === open ? open : undefined
}

/**
 * A run of slices under one heading: everything below it joins it, until the next. Chapters are
 * drawn in the order of their numbers, so `m.chapter("Capture", 1)` comes first; one with no number
 * yet comes after. Declaring one again, in another module, continues it.
 */
function chapter(name: string, number?: number): Noted {
  const made: ChapterData = { kind: "chapter", order: chapters++ }
  if (number !== undefined) made.number = number
  open = declare(name, made)
  return noting(open)
}

// ---------------------------------------------------------------------------
// Mapping functions
// ---------------------------------------------------------------------------

// A mapping runs once, on a copy of each field's schema before its step, to learn which fills each target.
const SOURCE = Symbol("source")
const GENERATE = Symbol("generate")

/** Each copy's field and declaration. A copy per field, so two fields that share a schema stay apart. */
const FIELDS = new WeakMap<object, { field: string; decl: DeclData }>()

/** Each declaration before a step, by its name, as `c` holds it. */
type InScope = [string, DeclData][]

/** `c`: each declaration's fields as copies, marked with where they came from; whole, it is the declaration. */
function scoped(scope: InScope): Record<string, Schemas> {
  return Object.fromEntries(
    scope.map(([name, decl]) => {
      const fields: Schemas = {}
      for (const [f, schema] of Object.entries(decl.fields)) {
        const copy = schema.clone()
        FIELDS.set(copy, { field: f, decl })
        fields[f] = copy
      }
      return [name, Object.assign(fields, { [SOURCE]: decl })]
    }),
  )
}

/** The fields of `decl`, each from `decl`. */
function contextOf(decl: DeclData): Context {
  return Object.fromEntries(Object.keys(decl.fields).map((f) => [f, decl]))
}

/** What `m.generate()` returns: a mapping and a specification take it for any field, and nothing else does. */
export interface Generated {
  readonly [GENERATE]: (string | DeclData)[]
}

function isGenerated(value: unknown): value is Generated {
  return typeof value === "object" && value !== null && GENERATE in value
}

/** A field by its name; a state view's event, whole, by its declaration. */
function input(value: unknown): string | DeclData {
  const field = typeof value === "object" && value !== null ? FIELDS.get(value) : undefined
  if (field !== undefined) return field.field
  const source = (value as { [SOURCE]?: DeclData } | undefined)?.[SOURCE]
  if (source) return source
  throw new Error(
    `${writtenAt()}  ${
      value instanceof z.ZodType
        ? "m.generate() takes fields of c, not a t. field: it goes in a mapping, or with nothing in a specification, where it is a value of its field's type. Write the specification as a function to name one: () => { const id = m.generate(); return { … } }."
        : `m.generate() takes fields of c, such as m.generate(c.AddNote.title), not ${String(value)}.`
    }`,
  )
}

/**
 * A value the handler makes: from fields before its step, such as `m.generate(c.AddNote.title)`; in
 * a state view, from the event, such as `m.generate(c.ItemAdded)` for a count; from nothing,
 * `m.generate()`, it is an id or a clock. In a specification, `m.generate()` is a value of its
 * field's type that no other generated value has. It returns a marker, so the probe can tell it from
 * a field or a constant.
 */
function generate(...inputs: unknown[]): Generated {
  return { [GENERATE]: inputs.map(input) }
}

/**
 * What a mapping put in each target: a field before its step, a constant from `t.literal()`, or a
 * generated value. Anything else, such as a field changed by `.describe()`, is computed, and
 * marked `built` for assembly to report.
 */
function probe(decl: DeclData, context: Context, scope: InScope, map?: MapFn): Flow {
  const flow: Flow = { decl, mapping: {}, context }
  if (!map) return flow
  const c = scoped(scope)
  let result: object
  try {
    result = map(c as never)
  } catch (error) {
    // The picture never refuses a model: the step is drawn, and what threw is an error.
    flow.threw = error instanceof Error ? error.message : String(error)
    return flow
  }
  for (const [field, value] of Object.entries(result)) {
    const from = typeof value === "object" && value !== null ? FIELDS.get(value) : undefined
    const def = (value as { _zod?: { def?: { type?: string; values?: unknown[] } } })?._zod?.def
    // Zod reads an array as the literal's values, so `t.literal([])` has none: it is the empty list.
    const values = def?.values?.length === 0 ? [[]] : def?.values
    flow.mapping[field] = isGenerated(value)
      ? { generate: value[GENERATE] }
      : from !== undefined
        ? { from: from.field, decl: from.decl }
        : def?.type === "literal" && values?.length === 1
          ? { value: values[0] }
          : { generate: [], built: true }
  }
  return flow
}

// ---------------------------------------------------------------------------
// The slice chain
// ---------------------------------------------------------------------------

type Flat<T> = { [K in keyof T]: T[K] } & {}
type FieldsOf<A> = A extends { readonly __fields: infer F extends Fields } ? F : never
type ContextOf<V> = V extends { readonly __context: infer Q extends Fields }
  ? Q
  : Record<never, never>

// biome-ignore lint/suspicious/noExplicitAny: any command's fields
type AnyCommand = Command<string, any>
// biome-ignore lint/suspicious/noExplicitAny: any event's fields
type AnyEvent = Event<string, any>
// biome-ignore lint/suspicious/noExplicitAny: any view's columns
type AnyView = View<string, any, boolean, any>

/**
 * A declaration before a step. `eq` is the columns a query's filter makes equal to the field of
 * the same name before it.
 */
type Entry = readonly [name: string, fields: Fields, eq: string]
type Ctx = readonly Entry[]

/** What a mapping's `c` is: each declaration before the step, by name. */
type Scope<C extends Ctx> = Flat<{ [E in C[number] as E[0]]: E[1] }>

/** A field as a query's filter mapping reads it, marked with where it came from. */
interface From<D extends string, F extends string> {
  readonly __from: `${D}.${F}`
}
type Marked<C extends Ctx> = Flat<{
  [E in C[number] as E[0]]: { [F in keyof E[1] & string]: E[1][F] & From<E[0], F> }
}>

/** The declarations that carry `K` by name, in order. A filter column is not a second one. */
type Sources<C, K extends string> = C extends readonly [
  infer E extends Entry,
  ...infer R extends Ctx,
]
  ? K extends keyof E[1]
    ? K extends E[2]
      ? Sources<R, K>
      : [E[0], ...Sources<R, K>]
    : Sources<R, K>
  : []

type FieldIn<C extends Ctx, N extends string, K extends string> = Extract<
  C[number],
  readonly [N, Fields, string]
>[1][K]

type Join<N> = N extends readonly [infer A extends string, infer B extends string]
  ? `${A} and ${B}`
  : N extends readonly [infer A extends string, ...infer R]
    ? `${A}, ${Join<R>}`
    : ""

/** An optional source field fits only an optional target, as it does in a mapping. */
type Fits<S, T extends AnyField> = S extends Fit<T> ? true : false

/** A field of `D` that would flow by name but does not fit: the sentence a mapping that sets it gets. */
type Unfit<
  D extends string,
  K extends string,
> = `${D}: ${K} doesn't fit. Set it to a field of its type, a t.literal() or m.generate().`

/** What keeps field `K` of `D` from flowing by name, as the instruction; never if it flows. */
type Problem<
  C extends Ctx,
  D extends string,
  T extends Fields,
  K extends keyof T & string,
  Step extends string,
> =
  Sources<C, K> extends readonly [infer N extends string]
    ? Fits<FieldIn<C, N, K>, T[K]> extends true
      ? never
      : Unfit<D, K>
    : Sources<C, K> extends readonly []
      ? K extends Needed<T>
        ? `${D}: ${K} has no source. Add ${K} to a step before ${Step}, or set it in the mapping.`
        : never
      : `${D}: ${K} comes from ${Join<Sources<C, K>>}. Set it in the mapping.`

/** The instruction for each field of `T`, which `D` declares, but those a mapping sets. */
type Problems<
  C extends Ctx,
  D extends string,
  T extends Fields,
  Step extends string,
  Set = never,
> = {
  [K in Exclude<keyof T & string, Set>]: Problem<C, D, T, K, Step>
}[Exclude<keyof T & string, Set>] extends infer P extends string
  ? P
  : never

/** The name `d.Name` carries. */
type NameOf<N> = N extends { readonly __name: infer S extends string } ? S : "it"

/** `N` if it is a declaration of kind `D`, or else the instruction. */
type Single<N, D> = N extends D
  ? N
  : N extends { readonly __name: infer S extends string; readonly __kind: infer K }
    ? `${S}: is ${Article<K>}, not ${Kinds<D>}. Pass ${Kinds<D>}.`
    : `A step names no declaration. Pass ${Kinds<D>} as d.Name.`

type Article<K> = K extends "event" ? "an event" : `a ${K & string}`
type Kinds<D> = D extends { readonly __kind: infer K } ? Article<K> : never

/** One declaration and its own fields, as the context its step starts. */
type Own<N> = readonly [readonly [NameOf<N>, FieldsOf<N>, never]]

/**
 * `d.Name` as written, or, where the context leaves a field of it unfilled and the mapping does not
 * set it, the instruction. The compiler first checks `d.Name` before it infers the mapping's result
 * `O`, while `O` is unknown, so that check passes.
 */
type Filled<C extends Ctx, N, D, Step extends string, O = Record<never, never>> = [
  Extra<O, FieldsOf<N>>,
] extends [never]
  ? N extends ExternalEvent
    ? Single<N, D>
    : unknown extends O
      ? Single<N, D>
      : [Problems<C, NameOf<N>, FieldsOf<N>, Step, keyof O | Recording<D>>] extends [never]
        ? Single<N, D>
        : Problems<C, NameOf<N>, FieldsOf<N>, Step, keyof O | Recording<D>>
  : `${NameOf<N>}: has no field ${Extra<O, FieldsOf<N>>}. Remove it from the mapping, or add it where ${NameOf<N>} is declared.`

/**
 * What a mapping sets that its target has no field for: `m.generate()` or a constant. A field of `c` there is no mistake: `(c) => c.PlayMove` passes a whole declaration,
 * and the target takes the fields it has.
 */
type Extra<O, T> = ExtraKey<O, Exclude<keyof O, keyof T>> & string
/** Each key on its own: a mapped type over `O` here would change how the mapping's `O` is inferred. */
type ExtraKey<O, K> = K extends keyof O
  ? O[K] extends { readonly __format: string }
    ? never
    : K
  : never

/** What recording sets, so no step fills it: an event's timestamp. */
type Recording<D> = D extends AnyEvent ? "timestamp" : never

/** The mapping a step takes: `c` holds each declaration before it, and `O` is what it sets. */
type Mapping<C extends Ctx, A, O> = (c: Scope<C>) => O & Out<FieldsOf<A>>

/** A view's key columns: the fields marked `.key()`. */
type KeysOf<F> = { [K in keyof F]: F[K] extends { readonly __key: true } ? K : never }[keyof F] &
  string

/**
 * One row when the view is no list and the filter names every key column, which a view with none
 * always does; otherwise many.
 */
type Rows<R, L, Cols> = L extends true
  ? "many"
  : [Exclude<KeysOf<R>, Cols>] extends [never]
    ? "one"
    : "many"

/** Why a filter of view `V` picks many rows. */
type Unpicked<V, R, L, Cols> =
  `${NameOf<V>}: query finds many rows (${L extends true ? "the view is a list" : `key column ${Exclude<KeysOf<R>, Cols> & string} isn't in the filter`}). Only an automation reads many, before its .command().`

/** The filter's columns, or the instruction. `Fan` says whether many rows are allowed here. */
type Filter<C extends Ctx, V, F, Fan extends boolean> =
  V extends View<string, infer R, infer L>
    ? F extends string
      ? F extends keyof R
        ? Sources<C, F> extends readonly [infer N extends string]
          ? Fits<FieldIn<C, N, F>, R[F]> extends true
            ? Rows<R, L, F> extends "one"
              ? F
              : Fan extends true
                ? F
                : Unpicked<V, R, L, F>
            : `${NameOf<V>}: ${F} doesn't fit the column. Map it.`
          : Sources<C, F> extends readonly []
            ? `${NameOf<V>}: ${F} has no source. Add ${F} to a step before .query(), or map it: (c) => ({ ${F}: c.… }).`
            : `${NameOf<V>}: ${F} comes from ${Join<Sources<C, F>>}. Map it.`
        : `${NameOf<V>}: has no column ${F}.`
      : F extends (c: Marked<C>) => infer O
        ? [Exclude<keyof O, keyof R>] extends [never]
          ? [O] extends [{ [Col in keyof O]: Col extends keyof R ? Fit<R[Col]> : never }]
            ? Rows<R, L, keyof O> extends "one"
              ? F
              : Fan extends true
                ? F
                : (c: Marked<C>) => Unpicked<V, R, L, keyof O>
            : (c: Marked<C>) => { [Col in keyof O]: Col extends keyof R ? Fit<R[Col]> : never }
          : (c: Marked<C>) => `${NameOf<V>}: has no column ${Exclude<keyof O, keyof R> & string}.`
        : never
    : never

/** A column name, or a mapping from the context to columns; `Filter` checks which. */
type FilterArg<C extends Ctx> = string | ((c: Marked<C>) => object)

/** The columns a filter makes equal to the field of the same name before the query. */
type Equal<F> = F extends string
  ? F
  : F extends (c: never) => infer O
    ? { [K in keyof O & string]: O[K] extends From<string, K> ? K : never }[keyof O & string]
    : never

/** `C` less the entry named `N`. */
type Without<C extends Ctx, N> = C extends readonly [infer E extends Entry, ...infer R extends Ctx]
  ? E[0] extends N
    ? Without<R, N>
    : readonly [E, ...Without<R, N>]
  : readonly []

/** `d.Name` of a name nothing declares, which is `any`: it fits a shape no declaration has. */
type Undeclared<N> = [N] extends [{ readonly __undeclared: true }] ? true : false

/**
 * The context after a query: the view joins it, by name, with its filter's equal columns. A view
 * queried again replaces its earlier row, since `c` holds one row per name. A view nothing declares
 * is its own error, so the context stays as it was and the steps after it say nothing more.
 */
type Queried<C extends Ctx, N, F> =
  Undeclared<N> extends true
    ? C
    : readonly [...Without<C, NameOf<N>>, readonly [NameOf<N>, FieldsOf<N>, Equal<F>]]

/** What a slice with no event yet offers in place of `.spec()`: the instruction. */
interface Gate<Msg extends string> {
  spec(name: string, spec: Msg): never
}

/** A translation's start: an external event, or, for anything else, the instruction to fix it. */
type Translated<E> = E extends ExternalEvent
  ? E
  : `${NameOf<E>}: not an external event. Start its slice with .automation(d.${NameOf<E>}).`

/**
 * What a `.query()` of view `N` with no filter is told, unless the view has one row. Only an
 * automation, before its command, may read every row, so only it is offered that.
 */
type Unfiltered<N, Fan extends boolean> = Fan extends true
  ? `${NameOf<N>}: query doesn't say which rows. Pass a column, a mapping, or () => ({}) for every row.`
  : `${NameOf<N>}: query doesn't say which row. Pass its key columns, or a mapping to them; only an automation reads every row, before its .command().`

/** `N` if it is a view of one row, with no key column, which needs no filter; or else the instruction. */
type OneRow<N, Fan extends boolean> =
  N extends View<string, infer R, false>
    ? [KeysOf<R>] extends [never]
      ? Single<N, AnyView>
      : Unfiltered<N, Fan>
    : Unfiltered<N, Fan>

/** A slice past its first step. Until it is complete it is drawn as far as it goes, and warns of what it lacks. */
export interface Slice {
  /** A note drawn as a sticky under the slice's name: `kind` is "question", "critical" or, by default, "info". */
  note(text: string, kind?: NoteKind): this
}

/** A slice that issues a command: an actor's, or an automation's. */
interface Issuing<P extends "change" | "automation"> extends Slice {
  /** Who issues the command; for an automation, the machine of ours that runs it, without one the first declared, or else System. */
  actor(...actors: P extends "change" ? [Actor, ...Actor[]] : [SystemActor]): this
  /** Where the actors see it; without one, the command's form is drawn as their screen. */
  screen(
    screen: P extends "change" ? Screen : "An automation has no screen. Remove .screen().",
  ): this
  /** The method is named after the command unless given. */
  service(
    service: P extends "change" ? Service : "An automation has no method. Remove .service().",
    method?: string,
  ): this
}

/** A state view. */
interface Showing extends Slice {
  actor(...actors: [Actor, ...Actor[]]): this
  /** Where the actors see it; without one, the view's table is drawn as their screen. */
  screen(screen: Screen): this
  service(service: `A state view's method has no name. Write .service(d.Api, "ListX").`): this
  /** A state view has no command to name its method after. */
  service(service: Service, method: string): this
}

/** A slice is written in story order, each step typed by those before it. Each call takes `d.Name`. */
export interface Start {
  /** State change: the command an actor issues. */
  command<N extends object>(
    command: Single<N, AnyCommand>,
  ): Commanded<Own<N>, FieldsOf<N>, "change">
  /** State view: the view its events build. */
  view<N extends object>(view: Single<N, AnyView>): Viewing<FieldsOf<N>, ContextOf<N>, NameOf<N>>
  /** Automation: an event of ours as it happens, or each row of a view it polls. */
  automation<N extends object>(
    trigger: N extends ExternalEvent
      ? `${NameOf<N>}: comes from outside. Start its slice with .translation(d.${NameOf<N>}).`
      : Single<N, AnyEvent | AnyView>,
  ): Triggered<Own<N>>
  /** Translation: an external event, which becomes a command. */
  translation<N extends object>(
    external: Translated<N> extends string ? Translated<N> : Single<N, AnyEvent>,
  ): Triggered<Own<N>, false>
}

/** What starts an automation or a translation is known; the command is not yet. */
export interface Triggered<C extends Ctx, Fan extends boolean = true>
  extends Issuing<"automation">,
    Gate<"A slice has no command. Add .command() and .event() before .spec()."> {
  /** Reads the one row of a view with no key column. */
  query<N extends object>(
    view: OneRow<N, Fan>,
  ): OneRow<N, Fan> extends string ? this : Triggered<Queried<C, N, never>, Fan>
  /** Reads a view: the row joins the context. Many rows, one command each. */
  query<N extends object, const F extends FilterArg<C>>(
    view: Single<N, AnyView>,
    filter: Filter<C, N, F, Fan>,
  ): Triggered<Queried<C, N, F>, Fan>
  /** The command it issues. The handler sees only the command, so the context is the command. */
  command<N extends object>(
    command: Filled<C, N, AnyCommand, ".command()">,
  ): Commanded<Own<N>, FieldsOf<N>, "automation">
  command<N extends object, O>(
    command: Filled<C, N, AnyCommand, ".command()", O>,
    map: Mapping<C, N, O>,
  ): Commanded<Own<N>, FieldsOf<N>, "automation">
}

/** An external event brings back what the call got: it joins the context. An event of ours is an outcome. */
type Kept<C extends Ctx, N> = N extends ExternalEvent
  ? readonly [...C, readonly [NameOf<N>, FieldsOf<N>, never]]
  : C

/** The command is issued; no event yet. */
export interface Commanded<C extends Ctx, Cmd extends Fields, P extends "change" | "automation">
  extends Issuing<P>,
    Gate<"A slice has no event. Add .event() before .spec()."> {
  /** Reads the one row of a view with no key column. */
  query<N extends object>(
    view: OneRow<N, false>,
  ): OneRow<N, false> extends string ? this : Commanded<Queried<C, N, never>, Cmd, P>
  /** What the handler reads: one row, so the filter names every key column. The row joins the context. */
  query<N extends object, const F extends FilterArg<C>>(
    view: Single<N, AnyView>,
    filter: Filter<C, N, F, false>,
  ): Commanded<Queried<C, N, F>, Cmd, P>
  /** What it records. An external event is a call, and the event that brings its data back. */
  event<N extends object>(
    event: Filled<C, N, AnyEvent, ".event()">,
  ): Handled<Kept<C, N>, Cmd, FieldsOf<N>, P>
  event<N extends object, O>(
    event: Filled<C, N, AnyEvent, ".event()", O>,
    map: Mapping<C, N, O>,
  ): Handled<Kept<C, N>, Cmd, FieldsOf<N>, P>
}

/**
 * Exactly one of `then`, the events recorded, or `reject`, why the command is refused. An
 * automation's or a translation's may leave out `when` and say `then: []`: nothing happens.
 */
export type Spec<C extends Fields, Em extends Fields, P extends "change" | "automation"> =
  | ({
      given?: OneOrMany<Example<"event">>
      when: Example<"command", C>
    } & (
      | { then: OneOrMany<Example<"event", Em> | string>; reject?: never }
      | { reject: string; then?: never }
    ))
  | (P extends "automation"
      ? { given?: OneOrMany<Example<"event">>; when?: never; then: readonly []; reject?: never }
      : never)

/** A complete slice that handles a command: the command and at least one event. */
export interface Handled<
  C extends Ctx,
  Cmd extends Fields,
  Em extends Fields,
  P extends "change" | "automation",
> extends Issuing<P> {
  /** Another event it can record: outcomes are alternatives, and each specification says which. */
  event<N extends object>(
    event: Filled<C, N, AnyEvent, ".event()">,
  ): Handled<Kept<C, N>, Cmd, Em | FieldsOf<N>, P>
  event<N extends object, O>(
    event: Filled<C, N, AnyEvent, ".event()", O>,
    map: Mapping<C, N, O>,
  ): Handled<Kept<C, N>, Cmd, Em | FieldsOf<N>, P>
  spec(name: string, spec: Spec<Cmd, Em, P> | (() => Spec<Cmd, Em, P>)): this
}

/** The view's event as `d.Name`, or the instruction. */
type Projected<R extends Fields, N> = N extends ExternalEvent
  ? `${NameOf<N>}: not stored. Translate it into an event of ours, then project that.`
  : [Misfit<FieldsOf<N>, R>] extends [never]
    ? Single<N, AnyEvent>
    : Unfit<NameOf<N>, Misfit<FieldsOf<N>, R>>

/** A state view's mapping: `c` holds only its event, and `O` is the columns it sets, no others. */
type ViewMapping<R extends Fields, N, O> = (
  c: { [P in NameOf<N>]: FieldsOf<N> },
) => O & Out<R, Misfit<FieldsOf<N>, R>> & { [K in Exclude<keyof O, keyof R>]: never }

/**
 * The view's event as `d.Name`, or, when its mapping sets what the view has no column for, the
 * instruction.
 */
type Mapped<R extends Fields, V extends string, N, O> = [Extra<O, R>] extends [never]
  ? Single<N, AnyEvent>
  : `${V}: has no column ${Extra<O, R>}. Remove it from the mapping, or add it to the view.`

/** The columns event `N` fills: those it carries, its timestamp, and those its mapping sets. */
type Fills<R extends Fields, N, O = Record<never, never>> = keyof R &
  (keyof FieldsOf<N> | keyof O | "timestamp") &
  string

/**
 * The instruction for each column of view `V` outside `S`, or never. A view of no known name,
 * declared rather than started, is not checked.
 */
type Unbuilt<V extends string, R extends Fields, S extends string> = string extends V
  ? never
  : Unfilled<V, Exclude<keyof R & string, S>>

type Unfilled<V extends string, K extends string> = K extends string
  ? `${V}: ${K} has no source. Add .event() with an event that carries ${K}, or set it in a mapping.`
  : never

/** The view is known; no event builds it yet. `S` is the columns its events fill. */
export interface Viewing<
  R extends Fields,
  Q extends Fields = Record<never, never>,
  V extends string = string,
> extends Showing,
    Gate<"A slice has no event. Add .event() before .spec()."> {
  /** An event that builds it. Each projects on its own, so a mapping reads only its event. */
  event<N extends object>(event: Projected<R, N>): Viewed<R, Q, V, Fills<R, N>>
  event<N extends object, O>(
    event: Mapped<R, V, N, O>,
    map: ViewMapping<R, N, O>,
  ): Viewed<R, Q, V, Fills<R, N, O>>
}

/**
 * A state view's example: `given` builds the rows, `when` holds its context's values, and `then` the
 * rows the screen shows. One with no context has no `when`, and a view cannot reject an event.
 */
export type ViewSpec<Q extends Fields, R extends Fields> = {
  given?: OneOrMany<Example<"event">>
  then: OneOrMany<Example<"view", R> | string>
} & ([keyof Q] extends [never] ? { when?: never } : { when: Given<Row<Q>> })

/** A complete state view: the view and at least one event. Its specification waits for every column. */
export interface Viewed<R extends Fields, Q extends Fields, V extends string, S extends string>
  extends Showing {
  event<N extends object>(event: Projected<R, N>): Viewed<R, Q, V, S | Fills<R, N>>
  event<N extends object, O>(
    event: Mapped<R, V, N, O>,
    map: ViewMapping<R, N, O>,
  ): Viewed<R, Q, V, S | Fills<R, N, O>>
  /** The fields it is read with, each filtering by equality on its column; without them, none. */
  context<F extends Fields>(fields: F): Viewed<R, F, V, S>
  spec(
    name: string,
    spec: [Unbuilt<V, R, S>] extends [never]
      ? ViewSpec<Q, R> | (() => ViewSpec<Q, R>)
      : Unbuilt<V, R, S>,
  ): this
}

function many<T>(clauses: OneOrMany<T> | undefined): T[] {
  if (clauses === undefined) return []
  return Array.isArray(clauses) ? [...(clauses as readonly T[])] : [clauses as T]
}

interface AnySpec {
  given?: OneOrMany<Example>
  when?: Example | Record<string, unknown>
  then?: OneOrMany<Example | string>
  reject?: string
}

/**
 * A state view's `when` is its context's values, which Zod checks as it checks an example's. Each
 * generated value, at any depth, becomes one value wherever the specification uses it, so the check
 * compares it as any other. A value Zod refuses is kept as written and is an error.
 */
function testData(name: string, spec: AnySpec, view?: SliceData): TestData {
  const made = new Map<unknown, unknown>()
  const fill = (schema: z.ZodType | undefined, value: unknown): unknown => {
    if (isGenerated(value)) {
      if (!made.has(value)) made.set(value, sample(schema, `${name}:${made.size}`))
      return made.get(value)
    }
    if (Array.isArray(value)) return value.map((v) => fill(inner(schema), v))
    if (
      typeof value !== "object" ||
      value === null ||
      Object.getPrototypeOf(value) !== Object.prototype
    )
      return value
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(inner(schema, k), v)]))
  }
  const invalid: NonNullable<TestData["invalid"]> = []
  const check = (decl: DeclData, fields: Schemas, data: object) => {
    const filled = fill(z.object(fields), data)
    const parsed = z.object(fields).partial().safeParse(filled)
    for (const issue of parsed.error?.issues ?? [])
      invalid.push({ decl, path: z.core.toDotPath(issue.path), message: issue.message })
    return (parsed.data ?? filled) as Record<string, unknown>
  }
  const example = (c: Example): ExampleData => ({
    decl: c[META].decl,
    data: check(c[META].decl, c[META].decl.fields, c[META].data),
  })
  const test: TestData = {
    name,
    given: many(spec.given).map(example),
    then:
      spec.reject === undefined
        ? many(spec.then).map((c) => (typeof c === "string" ? { description: c } : example(c)))
        : [{ message: spec.reject }],
  }
  if (view?.view && spec.when) test.context = check(view.view, view.context ?? {}, spec.when)
  else if (spec.when) test.when = example(spec.when as Example)
  if (invalid.length > 0) test.invalid = invalid
  return test
}

/** The schema of a value inside one of `schema`'s: an array's element, or an object's field `key`. */
function inner(schema: z.ZodType | undefined, key?: string): z.ZodType | undefined {
  type Def = { innerType?: z.ZodType; element?: z.ZodType; shape?: Schemas }
  let def = schema?._zod.def as Def | undefined
  while (def?.innerType) def = def.innerType._zod.def as Def
  return key === undefined ? def?.element : def?.shape?.[key]
}

/** A value `schema` accepts, the same on every run for the same seed. */
function sample(schema: z.ZodType | undefined, seed: string): unknown {
  const hex = createHash("sha256").update(seed).digest("hex")
  const n = Number.parseInt(hex.slice(0, 8), 16)
  const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
  const time = new Date(Date.UTC(2026, 0, 1) + (n % 525_600) * 60_000).toISOString()
  let options: unknown[] = []
  try {
    options =
      (z.toJSONSchema(schema ?? z.never(), { io: "input" }) as { enum?: unknown[] }).enum ?? []
  } catch {}
  const values = [
    options[n % options.length],
    uuid,
    time,
    time.slice(0, 10),
    `PT${(n % 59) + 1}M`,
    `${hex.slice(0, 8)}@example.com`,
    `https://example.com/${hex.slice(0, 8)}`,
    (n % 1000) + 1,
    n % 2 === 0,
    [],
  ]
  return values.find((v) => v !== undefined && schema?.safeParse(v).success) ?? uuid
}

// Each step copies, so a shared chain prefix can start several slices. The steps nothing extends are
// the slices, in the order written, so assembly finds every one. Every step is offered at runtime,
// whatever the compiler allows, so a model with errors is still drawn as far as it goes.
function chain(data: SliceData, context: Context, scope: InScope) {
  DRAFTS.add(data)
  const next = (patch: Partial<SliceData>, after: Context = context, inScope: InScope = scope) => {
    DRAFTS.delete(data)
    return chain({ ...data, ...patch }, after, inScope)
  }
  const use = (ref: unknown, as: string) => {
    const decl = resolve(ref, as) as DeclData
    return { decl, entry: [decl.name ?? "", decl] as [string, DeclData] }
  }
  return {
    [META]: data,
    command: (command: unknown, map?: MapFn) => {
      const { decl, entry } = use(command, "m.command")
      // An actor fills a state change's command; an automation's is filled from what is before it.
      const issued =
        data.trigger || data.polls ? probe(decl, context, scope, map) : probe(decl, {}, [])
      return next({ command: issued, beforeCommand: data.reads.length }, contextOf(decl), [entry])
    },
    view: (view: unknown) => next({ view: use(view, "m.view").decl }, {}, []),
    automation: (trigger: unknown) => {
      const { decl, entry } = use(trigger, "m.event")
      return next({ [decl.kind === "view" ? "polls" : "trigger"]: decl }, contextOf(decl), [entry])
    },
    translation: (external: unknown) => {
      const { decl, entry } = use(external, "m.event")
      return next({ trigger: decl }, contextOf(decl), [entry])
    },
    // The row's columns join the context, as an external event's fields do, where it lacks them.
    query: (view: unknown, filter?: string | MapFn) => {
      const { decl, entry } = use(view, "m.view")
      const read =
        typeof filter === "string"
          ? { decl, mapping: { [filter]: { from: filter } }, context }
          : probe(decl, context, scope, filter)
      return next({ reads: [...data.reads, read] }, { ...contextOf(decl), ...context }, [
        ...scope.filter(([name]) => name !== entry[0]),
        entry,
      ])
    },
    // A state view's event projects on its own. An external event brings back what the call got, so
    // its fields join the context; an event of ours is an outcome, and the next is an alternative to it.
    event: (event: unknown, map?: MapFn) => {
      const { decl, entry } = use(event, "m.event")
      if (data.view)
        return next({ events: [...data.events, probe(decl, contextOf(decl), [entry], map)] })
      return next(
        { events: [...data.events, probe(decl, context, scope, map)] },
        decl.external ? { ...contextOf(decl), ...context } : context,
        decl.external ? [...scope, entry] : scope,
      )
    },
    context: (fields: Schemas) => next({ context: fields }),
    // An automation is run by one machine of ours, and no one sees it.
    actor: (...actors: unknown[]) => {
      const named = actors.map((a) => resolve(a, "m.actor") as ActorData)
      return next(
        data.trigger || data.polls
          ? named[0]
            ? { system: named[0] }
            : {}
          : { actors: [...data.actors, ...named] },
      )
    },
    screen: (screen: unknown) => next({ screen: resolve(screen, "m.screen") as ScreenData }),
    service: (service: unknown, method?: string) => {
      const api = resolve(service, "m.service") as ServiceData
      return next({ service: method === undefined ? { service: api } : { service: api, method } })
    },
    // A function runs at assembly, after every module, so its examples may be declared below it.
    spec: (name: string, spec: AnySpec | (() => AnySpec)) => {
      // The slice's context, which a .context() after this call gives.
      const context =
        data.view && (data.context ?? [...DRAFTS].find((s) => s.view === data.view)?.context)
      const view = data.view ? { ...data, ...(context && { context }) } : undefined
      const test: TestData =
        typeof spec === "function"
          ? { name, given: [], then: [], later: () => testData(name, spec(), view) }
          : testData(name, spec, view)
      return next({ tests: [...data.tests, test] })
    },
    note: (text: string, kind?: NoteKind) => next({ notes: noted(data.notes, text, kind) }),
  }
}

/**
 * A slice as written: each call is kept, and made at assembly, once every module has run, so a slice
 * may name a declaration from a module that runs after it. Like a step, each call copies.
 */
function written(slice: Written): unknown {
  WRITTEN.add(slice)
  return new Proxy(
    {},
    {
      // Not a promise, so a slice an async function returns is the slice.
      get: (_, method) =>
        typeof method !== "string" || method === "then"
          ? undefined
          : (...args: unknown[]) => {
              WRITTEN.delete(slice)
              return written({ ...slice, calls: [...slice.calls, [method, args]] })
            },
    },
  )
}

/** A column of the diagram, written in story order. Pass a name only when the one it would take misleads. */
function slice(name?: string): Start {
  const empty: SliceData = {
    actors: [],
    reads: [],
    events: [],
    tests: [],
    site: caller(),
  }
  if (name !== undefined) empty.name = name
  const chapter = opened()
  if (chapter) empty.chapter = chapter
  return written({ start: () => chain(empty, {}, []), calls: [] }) as Start
}

// ---------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------

export interface Model {
  readonly [META]: ModelData
}

function model(name: string, spec: { description?: string } = {}): Model {
  return { [META]: { kind: "model", name, description: spec.description ?? "" } }
}

export const m = {
  actor,
  screen,
  service,
  event,
  command,
  view,
  generate,
  external,
  stream,
  chapter,
  slice,
  model,
}
