<script setup lang="ts">
import { ref, watchEffect } from "vue"
import Icon from "./Icon.vue"

const options = [
  { name: "light", label: "Light" },
  { name: "dark", label: "Dark" },
  { name: "default", label: "Default (follow system)" },
] as const
const saved = localStorage.getItem("em.theme")
const theme = ref(options.find((option) => option.name === saved)?.name ?? "default")

watchEffect(() => {
  document.documentElement.dataset.theme = theme.value
})
function choose(name: typeof theme.value) {
  theme.value = name
  localStorage.setItem("em.theme", name)
}
</script>

<template>
  <div class="theme" role="radiogroup" aria-label="Theme">
    <label v-for="{ name, label } in options" :key="name" class="control" :title="label">
      <input type="radio" name="theme" :value="name" :aria-label="label" :checked="theme === name" @change="choose(name)" />
      <Icon :name="name" />
    </label>
  </div>
</template>
