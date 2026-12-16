<script setup lang="ts">
defineProps<{ heading: string }>()
</script>

<template>
  <section class="sidebar-section">
    <h3>{{ heading }}</h3>
    <slot />
  </section>
</template>
