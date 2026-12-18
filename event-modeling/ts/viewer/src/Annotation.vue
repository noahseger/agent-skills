<script setup lang="ts">
import type { Note } from "../../src/types.ts"
import Mark from "./Mark.vue"

defineProps<{ note: Note }>()
</script>

<template>
  <p class="annotation said" tabindex="-1" :class="note.kind">
    <Mark :mark="note.kind" />
    <span><slot />{{ note.text }}</span>
  </p>
</template>
