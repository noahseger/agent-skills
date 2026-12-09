// examples/em is em's own model, and each of its specifications is a model: its given and when are
// calls, one per line of an index.ts after the import and the model. em runs on each. Specifications
// with the same calls describe one run, each slice its part: together they list every error and
// warning em prints, and a Declare or WriteSlice then is the event em records for the when. Each
// message is said by a slice whose note names the src/slices directory that prints it, and every
// message src/slices and src/types.ts can print is said by some specification.
import assert from "node:assert/strict"
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"
import { parse } from "@babel/parser"

import { load } from "../src/slices/load/load.ts"
import type { Message, SliceData, TestData } from "../src/types.ts"

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const dirs: string[] = []
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const em = await load(here("../examples/em"))
const specs = [...em.chapters.flatMap((c) => c.slices), ...em.unchaptered].flatMap((slice) =>
  slice.tests.map((spec) => ({ slice, spec })),
)

/** The model a specification is: its calls, after the import and, unless they make one, the model. */
function source({ given, when }: TestData): string[] {
  const calls = [...given, ...(when ? [when] : [])].flatMap(({ data }) => {
    const call = data.data ?? data.slice ?? data.call
    return call === undefined ? [] : [String(call)]
  })
  const model = calls.some((c) => c.includes("m.model(")) ? "" : 'export default m.model("Case")'
  return calls.length === 0 ? [] : ['import { d, m, t } from "#em"', model, ...calls]
}

/** Each error and warning em prints, and the events it records, once per model. */
const runs = new Map<string, Promise<{ printed: string[]; events: object[] }>>()
function run(lines: string[]) {
  const text = lines.join("\n")
  if (!runs.has(text)) runs.set(text, runOnce(lines))
  return runs.get(text) as Promise<{ printed: string[]; events: object[] }>
}
const WHERE = Symbol("where")
/** A model directory with `lines` as its index.ts. */
function written(lines: string[]): string {
  const dir = mkdtempSync(here("../tmp-em-"))
  dirs.push(dir)
  writeFileSync(join(dir, "index.ts"), `${lines.join("\n")}\n`)
  return dir
}
async function runOnce(lines: string[]) {
  const dir = written(lines)
  const of = (at: string) => lines[Number(at.split(":")[1]) - 1]
  try {
    const { messages, declared, written: slices } = await load(dir, { partial: true })
    const events = [
      ...declared.map(({ name, at, again, stream, system, missed }) => ({
        name,
        data: of(at),
        at,
        again,
        ...(stream && { stream: stream.name }),
        ...(system && { system: system.name }),
        ...(missed && { missed: missed.map((m) => m.message) }),
        [WHERE]: at,
      })),
      ...slices.map(({ line = "" }) => ({ slice: of(line), line, [WHERE]: line })),
    ]
    // The events the when records: those of its line.
    const last = `index.ts:${lines.length}`
    return {
      printed: messages.map(said),
      events: events.flatMap(({ [WHERE]: at, ...e }) => (at === last ? [e] : [])),
    }
  } catch (thrown) {
    return { printed: [said({ kind: "error", message: (thrown as Error).message })], events: [] }
  }
}

const said = ({ kind, message }: Pick<Message, "kind" | "message">) => `${kind}: ${message}`

/** The messages a specification says em prints: its reject, an error, or the rows of its then, warnings. */
function messagesOf({ then }: TestData): string[] {
  return then.flatMap((c) =>
    "message" in c
      ? [said({ kind: "error", message: c.message })]
      : "decl" in c && c.decl.kind === "view"
        ? [said({ kind: "warning", message: String(c.data.message) })]
        : [],
  )
}

/** The events of src/slices/events.ts a specification says em records for its when. */
const eventsOf = ({ then }: TestData) =>
  then.flatMap((c) =>
    "decl" in c && ["Declared", "SliceWritten"].includes(c.decl.name ?? "") ? [c.data] : [],
  )

/** The src/slices directories a slice's note names. */
const dirsOf = (slice: SliceData) =>
  (slice.notes ?? []).flatMap((n) =>
    [...n.text.matchAll(/src\/slices\/([\w-]+)/g)].map((m) => m[1]),
  )

const sorted = (list: string[]) => [...list].sort()

for (const { slice, spec } of specs)
  test(spec.name, async () => {
    const lines = source(spec)
    assert.notDeepEqual(lines, [], "no calls")
    const messages = messagesOf(spec)
    const events = eventsOf(spec)
    assert.notDeepEqual(spec.then, [], "says nothing")
    const em = await run(lines)
    assert.deepEqual(events.length > 0 ? em.events : [], events)
    const together = specs.filter((s) => source(s.spec).join("\n") === lines.join("\n"))
    assert.deepEqual(sorted(em.printed), sorted(together.flatMap((s) => messagesOf(s.spec))))
    for (const message of messages) assert.ok(dirsOf(slice).includes(ownerOf(message)), message)
  })

// A strict load refuses at the first conflict, before any slice is made or specification runs:
// not with every error, as it does otherwise. Each model here has an error after its conflict.
const create = ['m.command("Create", { id: t.string() })', 'm.event("Created", { id: t.string() })']
const records =
  'm.slice().command(d.Create).event(d.Created).spec("s", { when: d.Create({ id: "1" }), then: d.Created({ id: "1" }) })'
const misstep = "m.slice().comand()"
for (const [conflict, calls, refused] of [
  [
    "a name declared twice",
    ['m.screen("Form")', 'm.screen("Form")', misstep],
    "Form: declared twice, at index.ts:3 and index.ts:4. Keep one.",
  ],
  [
    "an event in two lanes",
    ['m.stream("L")', 'm.external("X")', 'm.event("E", {}).stream(d.L).external(d.X)', misstep],
    "E: in stream L and system X. Keep one: .stream() for ours, .external() for theirs.",
  ],
  [
    "a slice in two chapters",
    [
      ...create,
      'm.chapter("A")',
      'm.chapter("B")',
      `${records}.chapter(d.A).chapter(d.B)`,
      misstep,
    ],
    "Create: joins A and B. Keep one .chapter().",
  ],
  [
    "a method used twice",
    [
      ...create,
      'm.service("Api")',
      misstep,
      `${records}.service(d.Api)`,
      `${records}.service(d.Api)`,
    ],
    'Create  Api: Create is used twice, also by Create. Name this one with .service(d.Api, "Name").',
  ],
] as const)
  test(`a strict load refuses ${conflict} alone`, async () => {
    const lines = ['import { d, m, t } from "#em"', 'export default m.model("Case")', ...calls]
    await assert.rejects(load(written(lines)), { message: refused })
  })

// ---------------------------------------------------------------------------
// What src/slices and src/types.ts can print
// ---------------------------------------------------------------------------

/** A message as written in the source: its text, a NUL where a value goes. */
interface Template {
  file: string
  text: string
  /** Printed as it is, not a Misstep's, which the rule that catches it prints inside its own. */
  printed: boolean
}

// biome-ignore lint/suspicious/noExplicitAny: Babel's nodes, walked by their fields.
type Node = any
const VALUE = "\0"

/**
 * Every message the source can print, one per variant: each branch of a condition, and each call of
 * the function it is in, with that call's arguments. A table indexed by a value is a value, and each
 * of its entries is a template of its own.
 */
function templates(file: string): Template[] {
  const program = parse(readFileSync(file, "utf8"), {
    sourceType: "module",
    plugins: ["typescript"],
  })
  const parents = new Map<Node, Node>()
  const all: Node[] = []
  const walk = (node: Node, parent: Node) => {
    if (!node || typeof node.type !== "string") return
    parents.set(node, parent)
    all.push(node)
    for (const [key, value] of Object.entries(node))
      if (key !== "loc" && typeof value === "object")
        for (const child of Array.isArray(value) ? value : [value]) walk(child, node)
  }
  walk(program, undefined)
  const isFunction = (n: Node) => /Function/.test(n?.type)
  const nameOf = (fn: Node) => fn.id?.name ?? parents.get(fn)?.id?.name
  const callsOf = (fn: Node) =>
    nameOf(fn) ? all.filter((n) => n.type === "CallExpression" && n.callee.name === nameOf(fn)) : []
  /** What a name is bound to where it is used: a parameter, or a constant's value. */
  const bound = (id: Node): { fn: Node; index: number } | { value: Node } | undefined => {
    for (let scope = parents.get(id); scope; scope = parents.get(scope)) {
      if (isFunction(scope)) {
        const index = scope.params.findIndex((p: Node) => (p.left ?? p).name === id.name)
        if (index >= 0) return { fn: scope, index }
      }
      for (const statement of scope.body?.length ? scope.body : [])
        for (const d of statement.declarations ?? [])
          if (d.id.name === id.name && d.init) return { value: d.init }
    }
    return undefined
  }
  const entries: string[] = []
  const variants = (node: Node, args: Map<Node, Node[]>): string[] => {
    switch (node.type) {
      case "StringLiteral":
        return [node.value]
      case "TemplateLiteral":
        return node.quasis.reduce(
          (heads: string[], quasi: Node, i: number) =>
            heads.flatMap((head) =>
              (i === 0 ? [""] : variants(node.expressions[i - 1], args)).map(
                (value) => head + value + quasi.value.cooked,
              ),
            ),
          [""],
        )
      case "ConditionalExpression":
        return [...variants(node.consequent, args), ...variants(node.alternate, args)]
      case "BinaryExpression":
        return variants(node.left, args).flatMap((left) =>
          variants(node.right, args).map((right) => left + right),
        )
      case "Identifier": {
        if (node.name === "undefined") return []
        const b = bound(node)
        if (b && "fn" in b) {
          const arg = args.get(b.fn)?.[b.index]
          return arg ? variants(arg, args) : [VALUE]
        }
        const literal = /^(StringLiteral|TemplateLiteral|ConditionalExpression)$/
        return b && literal.test(b.value.type) ? variants(b.value, args) : [VALUE]
      }
      case "CallExpression": {
        // A function passed in, called for its text.
        const b = node.callee.type === "Identifier" && bound(node.callee)
        const fn = b && "fn" in b ? args.get(b.fn)?.[b.index] : undefined
        return isFunction(fn) && fn.body.type !== "BlockStatement"
          ? variants(fn.body, args)
          : [VALUE]
      }
      case "MemberExpression": {
        const b = node.computed && node.object.type === "Identifier" && bound(node.object)
        if (b && "value" in b && b.value.type === "ObjectExpression")
          for (const p of b.value.properties) entries.push(p.value.value)
        return [VALUE]
      }
      default:
        return [VALUE]
    }
  }
  /** Each call of each function the message is in that is called here, binds its parameters. */
  const expand = (message: Node, around: Node[], args: Map<Node, Node[]>): string[] => {
    const [fn, ...rest] = around
    if (!fn) return variants(message, args)
    return callsOf(fn).flatMap((call) =>
      expand(message, rest, new Map([...args, [fn, call.arguments]])),
    )
  }
  const messages = all.flatMap((n) => {
    const object = n.type === "CallExpression" && /^(error|warning)$/.test(n.callee.name)
    if (object)
      return n.arguments[0].properties.flatMap((p: Node) =>
        p.key.name === "message" ? [[p.value, true]] : [],
      )
    if (n.type !== "NewExpression") return []
    if (n.callee.name === "Error") return [[n.arguments[0], true]]
    return n.callee.name === "Misstep" ? [[n.arguments[1], false]] : []
  })
  const found = messages.flatMap(([message, printed]: [Node, boolean]) => {
    const around: Node[] = []
    for (let p = parents.get(message); p; p = parents.get(p))
      if (isFunction(p) && callsOf(p).length > 0) around.push(p)
    return expand(message, around, new Map()).map((text) => ({ file, text, printed }))
  })
  for (const text of entries) found.push({ file, text, printed: true })
  return found.filter((t, i) => found.findIndex((u) => u.text === t.text) === i)
}

const modules = (dir: string) =>
  readdirSync(here(dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts"))
    .map((f) => here(`${dir}/${f}`))
const printable = [...modules("../src/slices"), here("../src/types.ts")].flatMap(templates)
/** Whether `message` has the template's text, piece by piece, in order. */
function matches({ text }: Template, message: string): boolean {
  let from = 0
  for (const piece of text.split(VALUE)) {
    const at = message.indexOf(piece, from)
    if (at < 0) return false
    from = at + piece.length
  }
  return true
}
const fixed = ({ text }: Template) => text.replaceAll(VALUE, "").length

/** The src/slices directory of the template that says most of `message`. */
function ownerOf(message: string): string {
  const [best] = printable
    .filter((t) => t.printed && matches(t, message.replace(/^\w+: /, "")))
    .sort((a, b) => fixed(b) - fixed(a))
  return /src\/slices\/([\w-]+)/.exec(best?.file ?? "")?.[1] ?? ""
}

test("every message src/slices and src/types.ts can print has a specification", () => {
  const all = specs.flatMap(({ spec }) => messagesOf(spec)).map((m) => m.replace(/^\w+: /, ""))
  const unsaid = printable.filter((t) => !all.some((m) => matches(t, m)))
  assert.deepEqual(
    unsaid.map(({ file, text }) => `${file.split("/src/")[1]}: ${text.replaceAll(VALUE, "…")}`),
    [],
  )
})
