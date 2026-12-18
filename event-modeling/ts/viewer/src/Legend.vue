<script setup lang="ts">
import { computed } from "vue"
import Icon from "./Icon.vue"
import { ARROWHEAD, type Mark as Check, ICON, KIND, type Layout } from "./layout.ts"
import Mark from "./Mark.vue"
import SidebarSection from "./SidebarSection.vue"

const props = defineProps<{ layout: Layout; highlightedEdges: ReadonlySet<number> | undefined }>()
const checks: Check[] = ["error", "warning"]
const arrows = computed(() => {
  const reads = new Set(props.layout.edges.filter((e) => e.dashed).map((e) => e.relation))
  const label = (["query", "poll"] as const).filter((kind) => reads.has(kind)).join(" or ")
  const rows = [{ label: "Data flow direction", dashed: false }]
  if (label) rows.push({ label, dashed: true })
  return rows
})

function highlighted(dashed: boolean) {
  for (const i of props.highlightedEdges ?? []) {
    if (props.layout.edges[i]?.dashed === dashed) return true
  }
  return false
}
</script>

<template>
  <div class="legend panel">
    <SidebarSection heading="Elements">
      <div v-for="(label, kind) in KIND" :key="kind" class="swatch" :class="kind">
        <Icon :name="kind" /><span>{{ label }}</span>
      </div>
      <div v-for="{ label, dashed } in arrows" :key="label">
        <svg width="24" height="12" aria-hidden="true">
          <path class="edge" :class="{ dashed, lit: highlighted(dashed) }" :d="`M0 6 H${24 - ARROWHEAD / 2}`" />
        </svg>
        <span>{{ label }}</span>
      </div>
    </SidebarSection>
    <SidebarSection heading="Checks">
      <div v-for="check in checks" :key="check"><Mark :mark="check" /><span>{{ check }}</span></div>
    </SidebarSection>
    <SidebarSection heading="Notes">
      <div v-for="(_, kind) in ICON" :key="kind"><Mark :mark="kind" /><span>{{ kind }}</span></div>
    </SidebarSection>
  </div>
</template>
