<script setup lang="ts">
defineProps<{ control: { key: string; alternate?: string; label: string; run: () => void } }>()

function keyName(key: string) {
  return key === "+" ? "plus" : key
}
</script>

<template>
  <button
    class="control"
    type="button"
    :title="`${control.label} (${control.key})`"
    :aria-label="control.label"
    :aria-keyshortcuts="control.alternate ? `${keyName(control.key)} ${keyName(control.alternate)}` : keyName(control.key)"
    @click="control.run()"
  >
    <slot />
    <kbd v-if="/^[A-Z]$/.test(control.key)" aria-hidden="true">{{ control.key }}</kbd>
  </button>
</template>
