<script setup lang="ts">
import { useTemplateRef, watch } from "vue"
import type { SliceType } from "../../src/spec.ts"
import Icon from "./Icon.vue"
import { inspectorLabel, type Kind } from "./layout.ts"

const props = defineProps<{
  kind: Kind | "slice" | "chapter" | "model"
  sliceType?: SliceType | undefined
  subject?: string | number
}>()
defineEmits<{ close: [] }>()

// Start each selection at the top without replaying the panel's entrance.
const panel = useTemplateRef("panel")
watch(
  () => props.subject,
  () => panel.value?.scrollTo(0, 0),
  { flush: "post" },
)
</script>

<template>
  <aside ref="panel" class="detail" aria-label="Details">
    <header class="panel">
      <span class="kind" :class="kind">{{ inspectorLabel(kind, sliceType) }}</span>
      <h2 tabindex="-1"><slot name="title" /></h2>
      <button class="control" aria-label="Close details" type="button" title="Close (Esc)" @click="$emit('close')"><Icon name="close" /></button>
    </header>
    <div class="panel"><slot /></div>
  </aside>
</template>
