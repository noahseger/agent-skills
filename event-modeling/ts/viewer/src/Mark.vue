<script setup lang="ts">
import type { NoteKind } from "../../src/types.ts"
import { ICON_SIZE, MARK_R, type Mark, type Pt } from "./layout.ts"

// One symbol in the legend, inspector and canvas. In a drawing, at is its centre.
defineProps<{ mark?: Mark | NoteKind | undefined; at?: Pt }>()

// Keep the dot and stem distinct even at the compact canvas size.
const glyphs: Record<NoteKind, string> = {
  info: "M-1 -.9H.95V3.5H-1Z M-1.05 -2.8a1.05 1.05 0 1 0 2.1 0a1.05 1.05 0 1 0-2.1 0",
  critical: "M-1.1 -3.8H1.1L.78 1H-.78Z M-1 2.8a1 1 0 1 0 2 0a1 1 0 1 0-2 0",
  question:
    "M-2.85 -1.65C-2.75 -3.13-1.6 -4 .04 -4C1.72 -4 2.83 -3.11 2.83 -1.75C2.83 .34 .75 .15 .75 1.17H-.98C-.98 -.7 .98 -.66 .98 -1.73C.98 -2.24 .62 -2.54 .01 -2.54C-.65 -2.54-1.06 -2.19-1.14 -1.45Z M-1.1 2.92a1 1 0 1 0 2 0a1 1 0 1 0-2 0",
}
const SAID: Record<Mark | NoteKind, string> = {
  error: "Has an error",
  warning: "Unfinished",
  critical: "Critical note",
  question: "Question",
  info: "Note",
}
// Match the circular event icon's 21-unit diameter on a 24-unit grid.
const panelScale = 21 / 24
</script>

<template>
  <svg
    v-if="mark"
    class="badge"
    :class="[mark, { 'badge-line': !at }]"
    :x="at && at[0] - MARK_R"
    :y="at && at[1] - MARK_R"
    viewBox="-6 -6 12 12"
    :width="at ? 2 * MARK_R : ICON_SIZE"
    :height="at ? 2 * MARK_R : ICON_SIZE"
    role="img"
    :aria-label="SAID[mark]"
  >
    <path v-if="mark === 'error'" d="M0 -5.2a5.2 5.2 0 1 0 0 10.4 5.2 5.2 0 1 0 0 -10.4 M-1.6 -1.6l3.2 3.2 M-1.6 1.6l3.2 -3.2" />
    <path v-else-if="mark === 'warning'" d="M0 -5.2 5.4 4.6H-5.4Z M0 -1.2v1.9 M0 2.6v.1" />
    <g v-else :transform="at ? undefined : `scale(${panelScale})`">
      <circle r="6" />
      <path :d="glyphs[mark]" />
    </g>
  </svg>
</template>
