<script setup lang="ts">
import { computed } from "vue"
import type { Source } from "../../src/types.ts"
import { source } from "./layout.ts"

const props = defineProps<{ value: Source }>()
// Keep the operator with its operand. Break before arguments and properties
// without inserting invisible characters into a copied identifier.
const parts = computed(() => {
  const text = source(props.value).replace(/^([←=]) /, "$1\u00a0")
  return "from" in props.value ? text.split(/(?=[(.])/) : [text]
})
</script>

<template>
  <span class="mapping-source">
    <template v-for="(part, i) in parts" :key="i"><wbr v-if="i" />{{ part }}</template>
  </span>
</template>
