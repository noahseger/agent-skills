<script setup lang="ts">
import { computed } from "vue"
import Annotation from "./Annotation.vue"
import type { Board, BoardField } from "./board.ts"
import Icon from "./Icon.vue"
import Inspector from "./Inspector.vue"
import {
  type Box,
  type Column,
  connectionRows,
  FIRST_CARD_LABEL,
  firstCard,
  firstCardLabel,
  KIND,
  type Layout,
  matchesSpecCard,
  type Spec,
  type SpecCard,
  served,
  sliceRows,
} from "./layout.ts"
import MappingSource from "./MappingSource.vue"
import Messages from "./Messages.vue"
import Name from "./Name.vue"
import { rowPreview } from "./preview.ts"
import SidebarSection from "./SidebarSection.vue"
import SliceFacts from "./SliceFacts.vue"
import Specs from "./Specs.vue"

const props = defineProps<{
  box: Box | null
  column: Column
  layout: Layout
  model: Board
}>()
const emit = defineEmits<{
  preview: [id: string | null]
  close: []
  goto: [column: number]
  link: [canonical: string]
}>()
const slice = computed(() => props.column.slice)
const { row: previewRow, hover } = rowPreview<string>((id) => emit("preview", id))
// An automation represents its slice. Its name can also belong to an unrelated command.
const declaration = computed(() => (props.box?.kind === "automation" ? null : props.box))
const elements = computed(() => props.layout.boxes.filter((b) => b.column === props.column.index))

// Everything said about the selected element, in whichever slice says it; a slice's own are in its facts.
const said = computed(() => {
  const name = declaration.value?.name
  if (!name) return props.box ? props.column.messages : []
  const all = [...props.layout.columns.flatMap((c) => c.messages), ...props.layout.model.messages]
  return [...new Set(all)].filter((m) => m.element === name)
})

// A compact card is a reference; its fields and notes are where the element is drawn in full.
const full = computed(() => {
  const box = declaration.value
  return box?.compact ? (firstCard(props.layout, box) ?? box) : box
})
// The service belongs to the declaration, which may be in another slice.
const endpoint = computed(() => {
  if (!props.box) return served(slice.value)
  const card = full.value
  if (card?.kind !== "command" && card?.kind !== "readModel") return undefined
  const owner = props.layout.columns[card.column]
  return owner ? served(owner.slice) : undefined
})
const notes = computed(() => {
  if (declaration.value) return full.value?.notes
  if (props.column.notes?.length) return props.column.notes
  return slice.value.notes?.map((note) => ({ ...note, subject: props.column.title }))
})
const showsContext = computed(() => !props.box || props.box.kind === "ui")
const fields = computed(() => {
  if (showsContext.value) return slice.value.context ?? []
  const box = full.value
  if (!box) return []
  const typed = props.model.fields?.[box.name]
  return box.fields.map((name) => typed?.find((f) => f.name === name) ?? { name, type: "" })
})

// Each field with its type, then an object's own fields beneath it, indented.
const rows = computed(() => {
  const flat = (f: BoardField, depth: number): { f: BoardField; depth: number }[] => [
    { f, depth },
    ...(f.fields ?? []).flatMap((s) => flat(s, depth + 1)),
  ]
  return fields.value.flatMap((f) => flat(f, 0))
})

const mapping = computed(() =>
  props.box?.kind === "event" || props.box?.kind === "command"
    ? slice.value.mapping?.[props.box.name]
    : undefined,
)

const connections = computed(() =>
  props.box ? connectionRows(props.layout, props.box) : sliceRows(props.layout, elements.value),
)

// Prefer the occurrence in the example's slice, then the original declaration for prior events.
function previewExample(column: number, card: SpecCard | null) {
  if (!card) return hover(null)
  const matches = props.layout.boxes.filter((box) => matchesSpecCard(box, card))
  const target = matches.find((b) => b.column === column) ?? matches.find((b) => !b.compact)
  hover(target?.id ?? null)
}

// Automations and slices share their examples. A declaration can appear in many slices.
const groups = computed(() => {
  const box = declaration.value
  const here = props.column.index
  const mine = (s: Spec) => {
    if (!box) return s.column === here
    // An empty result is still an example of the view.
    return s.steps.some((step) =>
      step.cards.some(
        (card) =>
          matchesSpecCard(box, card) ||
          (box.kind === "readModel" && card.kind === "description" && card.name === box.name),
      ),
    )
  }
  const columns = [
    ...props.layout.columns.filter((col) => col.index === here),
    ...props.layout.columns.filter((col) => col.index !== here),
  ]
  return columns.flatMap((col) => {
    const specs = props.layout.specs.filter((s) => s.column === col.index && mine(s))
    if (specs.length === 0) return []
    const chapter = props.layout.chapters[col.chapter]?.title ?? ""
    return [
      { column: col.index, heading: chapter ? `${chapter} › ${col.title}` : col.title, specs },
    ]
  })
})
</script>

<template>
  <Inspector :subject="box?.id ?? column.index" :kind="box?.kind ?? 'slice'" :slice-type="slice.sliceType" @close="$emit('close')">
    <template #title>
      <Name v-if="box" :name="box.name" /><template v-else>{{ column.title }}</template>
    </template>
    <Annotation v-for="(note, i) in notes" :key="i" :note="note">
      <strong v-if="!declaration && note.subject !== column.title">{{ note.subject }} · </strong>
    </Annotation>

    <button v-if="box?.canonical" class="element named link" type="button" :aria-label="firstCardLabel(box)" @click="$emit('link', box.canonical)">
      <Icon name="first" />{{ FIRST_CARD_LABEL }}
    </button>

    <SidebarSection v-if="connections.length || endpoint" heading="Elements">
      <button v-for="{ box: next, label } in connections" :key="next.id" class="connection" type="button"
        :aria-description="label"
        v-on="previewRow(next.id)"
        @click="$emit('link', next.id)">
        <span class="kind" :class="next.kind">{{ KIND[next.kind] }}</span>
        <Name :name="next.name" />
        <Icon name="chevron" />
      </button>
      <div v-if="endpoint" class="connection">
        <span class="kind service">Service</span>
        <span class="named">{{ endpoint }}</span>
      </div>
    </SidebarSection>

    <SidebarSection v-if="rows.length" :heading="showsContext ? 'Context' : 'Fields'">
      <table>
        <tr v-for="({ f, depth }, i) in rows" :key="i">
          <td class="name" :style="{ '--depth': depth }">{{ f.name }}{{ f.optional ? "?" : "" }}</td>
          <td class="type">{{ f.type }}</td>
          <td class="hint">
            <span v-if="depth === 0 && full?.keys.includes(f.name)" class="kind" :class="box?.kind">KEY</span>
            <MappingSource v-else-if="depth === 0 && mapping?.[f.name]" :value="mapping[f.name]!" />
            <div v-if="f.description" class="said info">{{ f.description }}</div>
          </td>
        </tr>
      </table>
    </SidebarSection>

    <SliceFacts v-if="!box" :layout="layout" :column="column" />

    <!-- When the current slice has examples, their heading already links back to it. -->
    <SidebarSection v-if="declaration && !groups.some((g) => g.column === column.index) && elements.length > 1" heading="Slice">
      <dl><dt>Name</dt><dd><Name :name="column.label" link @click="$emit('goto', column.index)" /></dd></dl>
    </SidebarSection>

    <SidebarSection v-if="said.length" heading="Checks">
      <Messages :messages="said" :boxes="layout.boxes" :self="declaration?.name" />
    </SidebarSection>

    <SidebarSection v-if="groups.length" :heading="box?.kind === 'automation' ? 'Slice specifications' : 'Specifications'">
      <template v-for="g in groups" :key="g.column">
        <Name v-if="declaration" class="group" :name="g.heading" link @click="$emit('goto', g.column)" />
        <Specs :specs="g.specs" :mark="declaration" @hover="previewExample(g.column, $event)" />
      </template>
    </SidebarSection>
  </Inspector>
</template>
