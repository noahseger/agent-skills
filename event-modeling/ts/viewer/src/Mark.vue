<script setup lang="ts">
import type { NoteKind } from "../../src/types.ts"
import { MARK_R, type Mark, type Pt } from "./layout.ts"

// One symbol in the legend, inspector and canvas. In a drawing, at is its centre.
defineProps<{ mark?: Mark | NoteKind | undefined; at?: Pt }>()

const LETTER: Partial<Record<Mark | NoteKind, string>> = { critical: "!", question: "?", info: "i" }
const SAID: Record<Mark | NoteKind, string> = {
  error: "Has an error",
  warning: "Unfinished",
  critical: "Critical note",
  question: "Question",
  info: "Note",
}
const R = MARK_R
</script>

<template>
  <svg
    v-if="mark"
    class="badge"
    :class="[mark, { 'badge-line': !at }]"
    :x="at && at[0] - R"
    :y="at && at[1] - R"
    :viewBox="`${-R} ${-R} ${2 * R} ${2 * R}`"
    :width="2 * R"
    :height="2 * R"
    role="img"
    :aria-label="SAID[mark]"
  >
    <path v-if="mark === 'error'" d="M0 -5.2a5.2 5.2 0 1 0 0 10.4 5.2 5.2 0 1 0 0 -10.4 M-1.6 -1.6l3.2 3.2 M-1.6 1.6l3.2 -3.2" />
    <path v-else-if="mark === 'warning'" d="M0 -5.2 5.4 4.6H-5.4Z M0 -1.2v1.9 M0 2.6v.1" />
    <template v-else>
      <circle :r="R" />
      <text text-anchor="middle" dominant-baseline="central">{{ LETTER[mark] }}</text>
    </template>
  </svg>
</template>
