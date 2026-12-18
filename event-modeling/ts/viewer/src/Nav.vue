<script setup lang="ts">
import { computed, onMounted, onUnmounted, useTemplateRef, watch } from "vue"
import { identifiers } from "./identifiers.ts"
import type { Layout, Selection } from "./layout.ts"
import Mark from "./Mark.vue"
import { rowPreview } from "./preview.ts"

const props = defineProps<{
  layout: Layout
  overview: boolean
  hasQuestions: boolean
  selected: Selection | null
}>()
const preview = defineModel<number | null>("preview", { required: true })
const { row: previewRow } = rowPreview<number>((index) => {
  preview.value = index
})
const ids = computed(() => identifiers(props.layout))
const sel = computed(() => (typeof props.selected === "object" ? props.selected : null))
const selectedColumn = computed(() =>
  sel.value && "column" in sel.value ? sel.value.column : null,
)
const selectedChapter = computed(() =>
  sel.value && "chapter" in sel.value ? sel.value.chapter : null,
)
const nav = useTemplateRef("nav")
function revealSelection() {
  nav.value?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" })
}
// Overview numbers can wrap earlier titles and move the selected row.
watch([() => props.selected, () => props.overview], revealSelection, { flush: "post" })
// Opening the reference panel can put the selected slice below the fold.
const observer = new ResizeObserver(revealSelection)
onMounted(() => {
  if (nav.value) observer.observe(nav.value)
})
onUnmounted(() => observer.disconnect())
defineEmits<{ model: []; select: [column: number]; chapter: [chapter: number] }>()
</script>

<template>
  <aside class="nav" aria-label="Navigation and reference">
    <nav ref="nav" class="chapters panel" aria-label="Model, chapters and slices">
      <button type="button" :aria-current="selected === 'model' ? 'true' : undefined" @click="$emit('model')">
        Notes &amp; checks
        <Mark v-if="hasQuestions" mark="question" />
        <Mark :mark="layout.model.mark" />
      </button>
      <template v-for="(chapter, ci) in layout.chapters" :key="chapter.name + ci">
        <button
          v-if="chapter.title"
          type="button"
          class="chapter"
          :aria-current="ci === selectedChapter ? 'true' : undefined"
          @click="$emit('chapter', ci)"
        >
          <span v-if="overview" class="index">{{ ids.chapters[ci] }}</span>{{ chapter.title }}
        </button>
        <button
          v-for="col in layout.columns.filter((c) => c.chapter === ci)"
          :key="col.index"
          type="button"
          class="slice"
          :class="{ inside: chapter.title, previewed: preview === col.index }"
          v-on="previewRow(col.index)"
          :aria-current="col.index === selectedColumn ? 'true' : undefined"
          @click="$emit('select', col.index)"
        >
          <span><span v-if="overview" class="index">{{ ids.slices[col.index] }}</span>{{ col.title }}</span>
          <span class="said-slot"><Mark :mark="col.note" /></span>
          <span class="mark-slot"><Mark :mark="col.mark" /></span>
        </button>
      </template>
    </nav>
    <slot />
  </aside>
</template>
