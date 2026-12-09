// Declare: m.event(), m.command(), m.view() and the rest. What it rejects is a name or a lane: what
// one declaration says that the other declarations contradict.
import { error, type Message } from "../../types.ts"
import type { Declared } from "../events.ts"

/** A stream, a system and a chapter are one by name, however often declared; anything else is one declaration. */
export function declaredTwice({ name, at, again }: Declared): Message[] {
  return again.map((also) =>
    error({ message: `${name}: declared twice, at ${at} and ${also}. Keep one.`, element: name }),
  )
}

/** What names nothing is the lane's; what is not a declaration, the event's. */
export function laneNotFound({ name, missed = [] }: Declared): Message[] {
  return missed.map((thrown) =>
    error({
      message: thrown.element === "" ? `${name}: ${thrown.message}` : thrown.message,
      element: thrown.element || name,
    }),
  )
}

/** An event is in one lane, so not in both. */
export function inTwoLanes({ name, stream, system }: Declared): Message[] {
  if (stream?.kind !== "stream" || !system) return []
  return [
    error({
      message: `${name}: in stream ${stream.name} and system ${system.name}. Keep one: .stream() for ours, .external() for theirs.`,
      element: name,
    }),
  ]
}
