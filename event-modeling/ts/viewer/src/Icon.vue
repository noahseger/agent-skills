<script setup lang="ts">
import { ICON_SIZE } from "./layout.ts"

const filled = {
  command:
    "M1.8 10.6Q.6 10 2 9.4L21.2 2Q22.5 1.5 22 2.9L14.7 22Q14.1 23.4 13.4 22L10.3 14.4 18.2 5.8 9.6 12.9Z",
  event:
    "M22.5 12A10.5 10.5 0 1 1 1.5 12A10.5 10.5 0 1 1 22.5 12Z M5.8 12.4L7.5 10.7 10.6 13.8 16.5 7.8 18.2 9.5 10.6 17.2Z",
  readModel:
    "M2 4Q2 2 4 2H20Q22 2 22 4V20Q22 22 20 22H4Q2 22 2 20Z M4 8H9V13H4Z M11 8H20V13H11Z M4 15H9V20H4Z M11 15H20V20H11Z",
  automation:
    "M9.5 1.5h5l.8 3 2 1.2 3-.9 2.5 4.3-2.3 2v2l2.3 2-2.5 4.3-3-.9-2 1.2-.8 3h-5l-.8-3-2-1.2-3 .9-2.5-4.3 2.3-2v-2l-2.3-2 2.5-4.3 3 .9 2-1.2Z M16.4 12a4.4 4.4 0 1 1-8.8 0 4.4 4.4 0 1 1 8.8 0",
}

const paths = {
  ...filled,
  ui: "M2 3.75h20v13H2z M12 17v4 M7.5 21h9",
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
    <path v-if="name in filled" :d="paths[name]" fill="currentColor" fill-rule="evenodd" stroke="none" />
    <path v-else :d="paths[name]" />
  </svg>
</template>
