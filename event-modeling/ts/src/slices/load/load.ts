// Load: runs a model's modules, replays what their calls recorded as events, and has each slice
// judge them: Declare and Write Slice reject their own calls, and the model rules find what only the
// whole model shows.
import { readdirSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { type Feed, toFeed } from "../../spec.ts"
import {
  type Assembled,
  type DeclData,
  DRAFTS,
  type Exported,
  type ExternalData,
  META,
  type Message,
  Misstep,
  type ModelData,
  resolve as named,
  REGISTRY,
  type SliceData,
  type TestData,
  WRITTEN,
} from "../../types.ts"
import * as declare from "../declare/rules.ts"
import type { Declared, SliceWritten } from "../events.ts"
import * as modelRules from "../model/rules.ts"
import { modelView } from "../model/view.ts"
import * as writeSlice from "../write-slice/rules.ts"

export type { Assembled, Feed, Message }

/** What a model's calls recorded, and what its slices found in them. */
export interface Loaded extends Assembled {
  declared: Declared[]
  written: SliceWritten[]
}

export interface Options {
  /** Draw a model with errors instead of failing with them. */
  partial?: boolean
}

/** `path` is a model directory or a single module. */
export async function assemble(path: string, options: Options = {}): Promise<Feed> {
  return toFeed(await load(path, options))
}

/** `assemble` for modules already loaded. */
export function assembleModules(modules: readonly object[], options: Options = {}): Feed {
  return toFeed(loadModules(modules, options))
}

/** A module runs once per process, so a second load of the same files finds no slices. */
export async function load(path: string, options: Options = {}): Promise<Loaded> {
  const { modules, dir } = await importModel(path)
  return loadModules(modules, options, dir)
}

/**
 * Runs the model's modules, which declare what `REGISTRY` holds and write the slices, and returns
 * their exports. `dir` is the model's directory.
 */
export async function importModel(
  path: string,
): Promise<{ modules: object[]; files: string[]; dir: string }> {
  const { dir, files } = modelFiles(path)
  DRAFTS.clear()
  WRITTEN.clear()
  REGISTRY.clear()
  // One at a time, so the modules run in one order every load: by path, each after what it
  // imports. That order is the order slices are written in.
  const modules: object[] = []
  for (const f of files) modules.push((await import(pathToFileURL(resolve(f)).href)) as object)
  return { modules, files, dir }
}

/**
 * Takes what was declared and written since the last assembly, so one model's never reach the
 * next. `dir` is where a message says a declaration is from, relative to.
 */
export function loadModules(
  modules: readonly object[],
  options: Options = {},
  dir = process.cwd(),
): Loaded {
  try {
    return judged(modules, options, dir)
  } finally {
    DRAFTS.clear()
    WRITTEN.clear()
    REGISTRY.clear()
  }
}

/**
 * Messages come as the model is read: declarations, then which slices are drawn where, then each
 * slice as the canvas lists them, then the whole model. Two things claiming one name, chapter or
 * method: a partial load keeps the first and draws on, a strict one refuses at the first, before
 * anything after it runs.
 */
function judged(modules: readonly object[], options: Options, dir: string): Loaded {
  const model = modules.map(modelOf).find((m) => m !== undefined)
  if (!model) throw new Error('No model: add `export default m.model("Name")` to one file.')
  const refuse = (conflicts: Message[]) => {
    if (!options.partial && conflicts[0]) throw new Error(conflicts[0].message)
    return conflicts
  }
  const errors = new Map<SliceData, Message[]>()
  const of = (slice: SliceData, found: Message[]) => {
    const wrong = found.filter((m) => m.kind === "error")
    if (wrong.length > 0) errors.set(slice, [...(errors.get(slice) ?? []), ...wrong])
    return found
  }
  const declared = declarations(dir)
  const messages = [
    ...refuse(declared.flatMap(declare.declaredTwice)),
    ...declared.flatMap((e) => [...declare.laneNotFound(e), ...refuse(declare.inTwoLanes(e))]),
  ]
  const written = slices(dir)
  const view = modelView(declared, written)
  const usedTwice = writeSlice.methodUsedTwice()
  messages.push(
    ...writeSlice.builtTwice(written),
    ...view.drafts.flatMap((s) => of(s, refuse(writeSlice.joinsTwoChapters(s)))),
    ...view.slices.flatMap((at) => of(at.slice, writeSlice.rejections(at, view.external))),
    ...modelRules.problems(view),
    ...view.slices.flatMap((at) => of(at.slice, refuse(usedTwice(at)))),
  )
  messages.push(...modelRules.unfinished(view, messages))
  // Every error at once, so one run shows all there is to fix.
  const wrong = messages.filter((m) => m.kind === "error")
  if (!options.partial && wrong.length > 0) throw new Error(wrong.map((m) => m.message).join("\n"))
  const { streams, chapters, externals, loose, unchaptered, story } = view
  return {
    model,
    streams,
    chapters,
    externals,
    loose,
    unchaptered,
    story,
    messages,
    errors,
    declared,
    written,
  }
}

/** The model's directory, and its modules: those under it, or the one module `path` is. */
export function modelFiles(path: string): { dir: string; files: string[] } {
  const dir = statSync(path).isDirectory() ? path : dirname(path)
  return { dir, files: dir === path ? walk(path) : [path] }
}

/** The model's own modules under `dir`. */
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory())
        return entry.name === "node_modules" || entry.name.startsWith(".") ? [] : walk(path)
      return entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts") ? [path] : []
    })
}

/** The model a module exports by default. */
function modelOf(module: object): ModelData | undefined {
  const value = (module as { default?: unknown }).default
  const data =
    typeof value === "object" && value !== null && META in value
      ? (value as { [META]: Exported })[META]
      : undefined
  return data?.kind === "model" ? data : undefined
}

// ---------------------------------------------------------------------------
// Replaying the calls
// ---------------------------------------------------------------------------

/** What every declaration recorded since the last load, its lanes found. */
function declarations(dir: string): Declared[] {
  return [...REGISTRY].map(([name, { data, where, also }]) => ({
    name,
    data,
    at: at(where, dir),
    again: also.map((a) => at(a.where, dir)),
    ...(data.kind === "event" && laneOf(data)),
  }))
}

/** Each slice written since the last load, made and its specifications run now that every module has. */
function slices(dir: string): SliceWritten[] {
  make()
  return [...DRAFTS].map((slice) => {
    slice.tests = slice.tests.map(run)
    return { slice, ...(slice.site && { line: at(slice.site, dir) }) }
  })
}

/**
 * An event's lane is named where it is declared, and found once every module has run. Its steps and
 * the canvas read an external event's system from the event itself, so it is set there before any
 * slice is made; the rules read it from Declared.
 */
function laneOf(e: DeclData): Pick<Declared, "stream" | "system" | "missed"> {
  const missed: Misstep[] = []
  const find = (ref: object, as: string) => {
    try {
      return named(ref, as)
    } catch (thrown) {
      if (!(thrown instanceof Misstep)) throw thrown
      missed.push(thrown)
      return undefined
    }
  }
  const system = e.system && find(e.system, "m.external")
  if (system) e.external = system as ExternalData
  const stream = e.stream && find(e.stream, "m.stream")
  return { ...(stream && { stream }), ...(system && { system }), ...(missed[0] && { missed }) }
}

/** `file:///…/notes.ts:12:3` as `notes.ts:12`, from `dir`. */
function at(where: string, dir: string): string {
  const [, file = "", line = ""] = /^(.*):(\d+):\d+$/.exec(where) ?? []
  return `${relative(dir, file.startsWith("file:") ? fileURLToPath(file) : file)}:${line}`
}

/**
 * Makes every slice written, in the order written, now that every module has run. A call that
 * throws, such as one naming what nothing declares, is left out, and the slice keeps what it threw.
 */
function make(): void {
  const slices = [...WRITTEN]
  WRITTEN.clear()
  for (const { start, calls } of slices) {
    let step = start() as Record<string, (...args: unknown[]) => typeof step>
    const failed: Misstep[] = []
    for (const [method, args] of calls) {
      try {
        const call = step[method]
        if (!call) throw new Misstep("", `There is no step .${method}().`)
        step = call(...args)
      } catch (error) {
        failed.push(
          error instanceof Misstep
            ? error
            : new Misstep("", String(error instanceof Error ? error.message : error)),
        )
      }
    }
    if (failed.length > 0) (step as unknown as { [META]: SliceData })[META].failed = failed
  }
}

/** A specification written as a function runs now; what it throws is an error. */
function run(test: TestData): TestData {
  try {
    return test.later?.() ?? test
  } catch (error) {
    const threw = error instanceof Error ? error.message : String(error)
    return { name: test.name, given: [], then: [], threw }
  }
}
