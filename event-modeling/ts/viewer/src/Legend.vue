<script setup lang="ts">
import { computed } from "vue"
import Icon from "./Icon.vue"
import { ARROWHEAD, type Mark as Check, ICON, KIND, type Layout } from "./layout.ts"
import Mark from "./Mark.vue"
import SidebarSection from "./SidebarSection.vue"

const props = defineProps<{ layout: Layout; highlightedRead: boolean }>()
const checks: Check[] = ["error", "warning"]
const dashedLabel = computed(() => {
  const reads = new Set(props.layout.edges.filter((e) => e.dashed).map((e) => e.relation))
  return (["query", "poll"] as const).filter((kind) => reads.has(kind)).join(" or ")
})
</script>

<template>
  <div class="legend panel">
    <SidebarSection heading="Elements">
      <div v-for="(label, kind) in KIND" :key="kind" class="swatch" :class="kind">
        <Icon :name="kind" /><span>{{ label }}</span>
      </div>
    </SidebarSection>
    <SidebarSection v-if="dashedLabel" heading="Connections">
      <div>
        <svg width="24" height="12" aria-hidden="true">
          <path class="edge dashed" :class="{ lit: highlightedRead }" :d="`M0 6 H${24 - ARROWHEAD / 2}`" />
        </svg>
        <span>{{ dashedLabel }}</span>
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
