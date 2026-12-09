// What the model's calls recorded, in the order made. Loading a model replays its modules into these,
// every declaration before any slice; each slice reads them, and none reads another's internals.
import type { Exported, Misstep, SliceData } from "../types.ts"

/** `m.event()`, `m.command()`, `m.view()` and the rest: a name and what declares it. */
export interface Declared {
  name: string
  /** What the call declared, with each `.note()`, `.stream()` and `.external()` made on it. */
  data: Exported
  /** Where, as `notes.ts:12`, from the model's directory. */
  at: string
  /** Where the name is declared again, if it is. */
  again: string[]
  /** An event's `.stream()` and `.external()`, found once every module has run, and what names nothing. */
  stream?: Exported
  system?: Exported
  missed?: Misstep[]
}

/** `m.slice()` and its steps, `.spec()` and `.note()` among them, made once every module has run. */
export interface SliceWritten {
  /** What its steps name, how its mappings fill each field, its specifications run, what its calls threw. */
  slice: SliceData
  /** Where `m.slice()` is called, as `notes.ts:12`. */
  line?: string
}
