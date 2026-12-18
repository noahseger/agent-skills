<script setup lang="ts">
import {
  MARK_R,
  NOTE_PAD,
  NOTE_TEXT_X,
  NOTE_W,
  type NoteBadge,
  STICKY_LINE,
  type Sticky,
  SUMMARY_PAD,
} from "./layout.ts"
import Mark from "./Mark.vue"

// A note on the canvas: square paper in its kind's colour, lighter than the card it is about, level
// with it: its kind's badge, then its text, as in a panel.
defineEmits<{ open: [] }>()
defineProps<{ sticky: Sticky | NoteBadge; scale: number }>()
</script>

<template>
  <g class="sticky" :class="sticky.kind" :transform="`translate(${sticky.x} ${sticky.y})`" role="button" tabindex="0"
    @click.stop="$emit('open')"
    @keydown.enter.stop="$emit('open')"
    @keydown.space.stop.prevent="$emit('open')"
    :aria-label="`${sticky.kind} note on ${sticky.subject}: ${sticky.text}`">
    <title>{{ sticky.subject }}: {{ sticky.text }}</title>
    <g v-if="!('lines' in sticky)" :transform="`scale(${1 / scale})`">
      <Mark :mark="sticky.kind" :at="[0, 0]" />
      <text v-if="sticky.count" class="summary" :x="MARK_R + SUMMARY_PAD" dominant-baseline="central">{{ sticky.count }}</text>
    </g>
    <template v-else>
      <rect class="paper" :width="NOTE_W" :height="sticky.h" />
      <Mark :mark="sticky.kind" :at="[NOTE_PAD + MARK_R, NOTE_PAD + 7]" />
      <text v-for="(line, i) in sticky.lines" :key="i" :x="NOTE_TEXT_X" :y="NOTE_PAD + 10 + i * STICKY_LINE">{{ line }}</text>
    </template>
  </g>
</template>
