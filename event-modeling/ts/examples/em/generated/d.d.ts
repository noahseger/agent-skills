// Written by em types from what the model declares, so d is typed. Do not edit.
import type { Actor, Chapter, Command, Event, Field, Screen, Stream, View } from "#em"

declare module "#em" {
  interface Registry {
    Canvas: Screen
    Check: Chapter
    Declare: Command<"Declare", { call: Field<string> }>
    Declared: Event<"Declared", { name: Field<string>; data: Field<string>; at: Field<string>; again: Field<string[]>; stream: Field<string | undefined>; system: Field<string | undefined>; missed: Field<string[] | undefined> }>
    Editor: Screen
    Load: Command<"Load", {}>
    Loaded: Event<"Loaded", {}>
    Messages: View<"Messages", { message: Field<string, string, true> }, false>
    ModelProblems: View<"ModelProblems", { message: Field<string, string, true> }, false>
    Modeler: Actor
    SliceWritten: Event<"SliceWritten", { slice: Field<string>; line: Field<string> }>
    Source: Stream
    Terminal: Screen
    Write: Chapter
    WriteSlice: Command<"WriteSlice", { call: Field<string> }>
  }
}
//# sourceMappingURL=d.d.ts.map
