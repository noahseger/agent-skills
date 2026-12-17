<script setup lang="ts">
import { ICON_SIZE } from "./layout.ts"

const paths = {
  ui: "M2 3.75h20v13H2z M12 17v4 M7.5 21h9",
  command: "M2 9.8 21.5 2.5 14.2 22l-3.4-8.8L2 9.8Z M10.8 13.2 21.5 2.5",
  event: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8 12l3 3 5-6",
  readModel: "M3.75 3.75h16.5v16.5H3.75z M3.75 9h16.5 M3.75 14.5h16.5 M10 9v11.25",
  automation:
    "M9.8 2h4.4l.6 2.6 2.2 1.3 2.6-.8 2.2 3.8-2 1.9v2.4l2 1.9-2.2 3.8-2.6-.8-2.2 1.3-.6 2.6H9.8l-.6-2.6L7 18.1l-2.6.8-2.2-3.8 2-1.9v-2.4l-2-1.9 2.2-3.8 2.6.8 2.2-1.3Z M15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0",
  external:
    "M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 1 1 19 0 M2.5 12h19 M12 2.5C6.5 7 6.5 17 12 21.5C17.5 17 17.5 7 12 2.5Z",
  chapters: "M3 5h1 M8 5h13 M3 12h1 M8 12h13 M3 19h1 M8 19h13",
  light:
    "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2 M12 21v2 M1 12h2 M21 12h2 M4 4l1.5 1.5 M18.5 18.5 20 20 M4 20l1.5-1.5 M18.5 5.5 20 4",
  dark: "M21 14a9.5 9.5 0 0 1-11-11 9.5 9.5 0 1 0 11 11Z",
  default: "M2 4h20v13H2z M12 17v4 M7 21h10",
  up: "M12 22V2 M4 10l8-8 8 8",
  down: "M12 2v20 M4 14l8 8 8-8",
  left: "M22 12H2 M10 4l-8 8 8 8",
  right: "M2 12h20 M14 4l8 8-8 8",
  shift: "M12 1.25 1.25 13H7v9.75h10V13h5.75Z",
  keyboard:
    "M2 5h20v14H2z M6 9h.1 M10 9h.1 M14 9h.1 M18 9h.1 M6 12h.1 M10 12h.1 M14 12h.1 M18 12h.1 M8 15h8",
  legend: "M3 4h6v6H3z M3 14h6v6H3z M13 7h8 M13 17h8",
  fit: "M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5",
  minus: "M5 12h14",
  plus: "M5 12h14 M12 5v14",
  first: "M4 4v16 M21 12H8 M14 6l-6 6 6 6",
  chevron: "M9 6l6 6-6 6",
  close: "M6 6l12 12 M6 18L18 6",
}
defineProps<{ name: keyof typeof paths }>()
</script>

<template>
  <svg class="icon" :width="ICON_SIZE" :height="ICON_SIZE" viewBox="0 0 24 24" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
