<script setup lang="ts">
import type { SliceType } from "../../src/spec.ts"
import Icon from "./Icon.vue"
import { inspectorLabel, type Kind } from "./layout.ts"

defineProps<{ kind: Kind | "slice" | "model"; sliceType?: SliceType | undefined }>()
defineEmits<{ close: [] }>()
</script>

<template>
  <aside class="detail" aria-label="Details">
    <header class="panel">
      <span class="kind" :class="kind">{{ inspectorLabel(kind, sliceType) }}</span>
      <h2 tabindex="-1"><slot name="title" /></h2>
      <button class="control" aria-label="Close details" type="button" title="Close (Esc)" @click="$emit('close')"><Icon name="close" /></button>
    </header>
    <div class="panel"><slot /></div>
  </aside>
</template>
