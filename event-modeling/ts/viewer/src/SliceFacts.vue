<script setup lang="ts">
import { computed } from "vue"
import type { Column, Layout } from "./layout.ts"
import MappingSource from "./MappingSource.vue"
import Messages from "./Messages.vue"
import Name from "./Name.vue"
import SidebarSection from "./SidebarSection.vue"

const props = defineProps<{ layout: Layout; column: Column }>()

const slice = computed(() => props.column.slice)
</script>

<template>
  <SidebarSection v-if="slice.mapping" heading="Mapping">
    <dl>
      <template v-for="(fields, event) in slice.mapping" :key="event">
        <template v-for="(src, field) in fields" :key="field">
          <dt><Name :name="String(event)" />.{{ field }}</dt>
          <dd><MappingSource :value="src" /></dd>
        </template>
      </template>
    </dl>
  </SidebarSection>
  <SidebarSection v-if="column.messages.length" heading="Checks">
    <Messages :messages="column.messages" :boxes="layout.boxes" />
  </SidebarSection>
</template>
