// The compiler's errors for `em view`, one line each, from one tsgo process that rechecks only what changed.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { API, type Diagnostic, DiagnosticCategory, type Snapshot } from "typescript/unstable/async"

import { typesOf } from "./registry.ts"
import type { Message } from "./types.ts"

export interface Checker {
  /** Every compiler error in the model, one line each. */
  check(): Promise<Message[]>
}

/**
 * What `em init` writes into tsconfig.json, and what a model without one is checked with. They let
 * node run the model unbuilt; verbatimModuleSyntax stops node loading type-only imports.
 */
export const COMPILER_OPTIONS = {
  module: "nodenext",
  strict: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  erasableSyntaxOnly: true,
  verbatimModuleSyntax: true,
}

/** `path` is a model directory or a single module, checked with the tsconfig.json beside it. */
export function checker(path: string): Checker {
  const single = !statSync(path).isDirectory()
  const root = single ? dirname(resolve(path)) : resolve(path)
  const config = join(root, "tsconfig.json")
  const standIn = existsSync(config)
    ? undefined
    : JSON.stringify({
        compilerOptions: COMPILER_OPTIONS,
        ...(single && { files: [resolve(path)] }),
      })
  const api = new API({
    cwd: root,
    ...(standIn && {
      fs: {
        readFile: (f: string) => (f === config ? standIn : undefined),
        fileExists: (f: string) => (f === config ? true : undefined),
      },
    }),
  })
  // Modification times, not the watcher's file name: editors save through temporary files.
  let seen = new Map<string, number>()
  let snapshot: Snapshot | undefined

  return {
    async check() {
      const files = single ? [resolve(path)] : modelFiles(root)
      // d.d.ts types d; it is no model module, but the program reads it.
      const generated = typesOf(root)
      const read = existsSync(generated) ? [...files, generated] : files
      const now = new Map(read.map((f) => [f, statSync(f).mtimeMs]))
      const previous = snapshot
      // A file the server holds open is never reread from disk, so the project is opened instead.
      snapshot = await api.updateSnapshot(
        previous
          ? {
              fileChanges: {
                created: read.filter((f) => !seen.has(f)),
                deleted: [...seen.keys()].filter((f) => !now.has(f)),
                changed: read.filter((f) => seen.has(f) && seen.get(f) !== now.get(f)),
              },
            }
          : { openProjects: [config] },
      )
      await previous?.dispose()
      seen = now
      const program = snapshot.getProject(config)?.program
      if (!program) return []
      const lines: Message[] = []
      for (const file of files) {
        const found = [
          ...(await program.getSyntacticDiagnostics(file)),
          ...(await program.getSemanticDiagnostics(file)),
        ]
        const text = readFileSync(file, "utf8")
        const errors = found.filter((d) => d.category === DiagnosticCategory.Error)
        const early = [...new Set(errors.flatMap(usedEarly))]
        const many = early.length > 1
        if (early.length > 0)
          lines.push({
            kind: "error",
            message: `${early.join(", ")}: used above ${many ? "their declarations" : "its declaration"} in ${relative(root, file)}. Move ${many ? "them" : "it"} up.`,
            element: "",
          })
        for (const d of errors)
          if (usedEarly(d).length === 0) lines.push(...describe(d, text, relative(root, file)))
      }
      return lines
    },
  }
}

/** The same modules `load` imports from a model directory. */
function modelFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory())
        return entry.name === "node_modules" || entry.name.startsWith(".") ? [] : modelFiles(path)
      return entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts") ? [path] : []
    })
}

/** "Block-scoped variable 'X' used before its declaration." and "Variable 'X' is used before being assigned." */
const USED_EARLY = [2448, 2454]

/** The name a diagnostic says is used above its declaration, if it says one. */
function usedEarly(d: Diagnostic): string[] {
  const name = USED_EARLY.includes(d.code) ? d.text.match(/'(\w+)'/)?.[1] : undefined
  return name === undefined ? [] : [name]
}

/** A string literal type in a diagnostic, its quotes escaped. */
const QUOTED = /"((?:[^"\\]|\\.)*)"/g
/** The type a line of a diagnostic says it wanted, where the package's types put an instruction. */
const WANTED = /is not assignable to (?:parameter of )?type '(.*)'\.$/
/** The package's instruction: `Element: problem. Fix.`, or a sentence about no one element. */
const INSTRUCTION = /^(?:(\w+): )?([^.]+)\.(?: |$)/
/** A field's problem, which assembly finds too. */
const FIELD = /^(\w+) (?:has no source|doesn't fit|comes from)/
/** What an unfinished slice is told; every other instruction says something is wrong. */
const UNFINISHED = ["A slice has no command", "A slice has no event"]
/** A mapping's result that is not a field its target takes; the target may be `O[K] & Fit<…>`. */
const UNFIT = /^Type '.*' is not assignable to type '(?:[^']* & )?(?:Fit<|\{ readonly __value)/
const UNSET = /Property '(\w+)' is missing in type '.*' but required in type 'Pick</
const LAST_OVERLOAD = "The last overload gave the following error."
/** A property of an object, such as a specification's `when`, whose value does not fit. */
const PART = /^Types of property '(\w+)' are incompatible\.$/
/** The example a part of a specification takes. */
const EXAMPLE = /type 'Example<"(command|event|view)"/

/**
 * `file:line  instruction`. The package's own type errors become the instruction they carry, one
 * line per field when there are several.
 */
function describe(d: Diagnostic, text: string, file: string): Message[] {
  const at = `${file}:${text.slice(0, d.pos).split("\n").length}  `
  const lines = messages(d)
  for (const line of lines) {
    const told = [...(line.match(WANTED)?.[1] ?? "").matchAll(QUOTED)].flatMap((q) => {
      const said = (q[1] ?? "").replaceAll('\\"', '"')
      const m = said.match(INSTRUCTION)
      return m ? [instruction(`${at}${said}`, m[1] ?? "", m[2] ?? "")] : []
    })
    if (told.length > 0) return told
  }
  // The mapping's key whose value does not fit.
  const target = text.slice(d.pos, d.end)
  if (UNFIT.test(d.text))
    return [
      instruction(
        `${at}${target}: doesn't fit. Set it to a field of its type, a t.literal() or m.generate().`,
        "",
        `${target} doesn't fit`,
      ),
    ]
  const unset = lines.map((l) => l.match(UNSET)?.[1]).find((f) => f !== undefined)
  if (unset)
    return [
      instruction(
        `${at}${unset}: doesn't fit, so the mapping must set it.`,
        "",
        `${unset} doesn't fit`,
      ),
    ]
  // A part of a specification that does not fit: the deepest property the chain names, where written.
  const part = lines.findLastIndex((l) => PART.test(l))
  const name = lines[part]?.match(PART)?.[1]
  if (name) {
    // The span may be only the arrow of a specification written as a function, so look past it.
    const written = text.slice(d.pos).search(new RegExp(`\\b${name}\\s*:`))
    const line = text.slice(0, d.pos + Math.max(written, 0)).split("\n").length
    const kind = lines[part + 1]?.match(EXAMPLE)?.[1]
    // The slice's command is the last one written before its specification.
    const command = [...text.slice(0, d.pos).matchAll(/\.command\(d\.(\w+)/g)].at(-1)?.[1]
    const wants =
      kind === "command"
        ? `the slice's command, as d.${command ?? "Command"}({ … })`
        : kind
          ? `an example of ${kind === "event" ? "an event" : "a view"}, as d.Name({ … })`
          : undefined
    return [
      instruction(
        `${file}:${line}  ${name}: doesn't fit.${wants ? ` It takes ${wants}.` : ` ${lines[part + 1] ?? ""}`}`,
        "",
        `${name} doesn't fit`,
      ),
    ]
  }
  // A failed overload call heads a chain; the last overload's reason is the line after it.
  const last = lines.indexOf(LAST_OVERLOAD)
  return [
    {
      kind: "error",
      message: `${at}${(last >= 0 ? lines[last + 1] : lines[0]) ?? ""}`,
      element: "",
    },
  ]
}

/** How the viewer says an instruction: about `element`, or, with none, as a sentence of its own. */
function instruction(message: string, element: string, problem: string): Message {
  const field = problem.match(FIELD)?.[1]
  return {
    kind: UNFINISHED.includes(problem) ? "warning" : "error",
    message,
    element,
    ...(field !== undefined && { fields: [field] }),
  }
}

function messages(d: Diagnostic): string[] {
  return [d.text, ...(d.messageChain ?? []).flatMap(messages)]
}
