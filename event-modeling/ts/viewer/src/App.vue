<script setup lang="ts">
import monoLicense from "@fontsource/space-mono/LICENSE?raw"
import sansLicense from "@fontsource-variable/cabin/LICENSE?raw"
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, useTemplateRef } from "vue"
import type { Feed } from "../../src/spec.ts"
import Annotation from "./Annotation.vue"
import type { Board } from "./board.ts"
import Canvas from "./Canvas.vue"
import Detail from "./Detail.vue"
import Icon from "./Icon.vue"
import Inspector from "./Inspector.vue"
import Legend from "./Legend.vue"
import {
  ARROWHEAD,
  type Box,
  boxOf,
  crumbs,
  fromHash,
  hashOf,
  layout,
  modelNotes,
  nextMark,
  type Scope,
  type Selection,
} from "./layout.ts"
import Mark from "./Mark.vue"
import Messages from "./Messages.vue"
import { measure } from "./measure.ts"
import Nav from "./Nav.vue"
import { read } from "./read.ts"
import ShortcutButton from "./ShortcutButton.vue"
import SidebarSection from "./SidebarSection.vue"
import ThemeSwitch from "./ThemeSwitch.vue"

const model = ref<Board | null>(null)
const error = ref<string | null>(null)
const live = ref(false)

const selection = ref<Selection | null>(null)
const picked = computed(() =>
  typeof selection.value === "object" && selection.value && "column" in selection.value
    ? selection.value
    : null,
)
/** The selected slice or chapter, which the canvas fits. */
const scope = computed<Scope | null>(() =>
  typeof selection.value === "object" ? selection.value : null,
)
/** The keyboard leads, so hover shows nothing, from a key press until the mouse next moves. */
const keyed = ref(false)
const previewColumn = ref<number | null>(null)
const previewConnection = ref<string | null>(null)

const canvas = useTemplateRef("canvas")
const zoomControls = [
  { key: "-", label: "Zoom out", icon: "minus", run: () => canvas.value?.zoom(0.8) },
  { key: "0", label: "Reset zoom to 100%", icon: null, run: () => canvas.value?.zoom() },
  { key: "+", alternate: "=", label: "Zoom in", icon: "plus", run: () => canvas.value?.zoom(1.25) },
  { key: "F", label: "Fit model or return", icon: "fit", run: () => canvas.value?.toggleFit() },
] as const

const breakpoint = window.matchMedia("(max-width: 960px)")
const compact = ref(breakpoint.matches)
const drawerOpen = ref(false)
const navigationVisible = computed(() => !compact.value || drawerOpen.value)
const chaptersButton = useTemplateRef("chaptersButton")

function showLegend() {
  const saved = localStorage.getItem("em.legend")
  return saved ? saved === "open" : !compact.value
}
const guides = reactive({ legend: showLegend(), shortcuts: false })
const guideArea = useTemplateRef("guideArea")
function resetNavigation() {
  compact.value = breakpoint.matches
  drawerOpen.value = false
  guides.legend = showLegend()
}
function openDrawer() {
  drawerOpen.value = true
  nextTick(() => {
    const chapters = document.querySelector(".chapters")
    const target =
      chapters?.querySelector("button[aria-current]") ?? chapters?.querySelector("button")
    if (target instanceof HTMLElement) target.focus()
  })
}
function closeDrawer() {
  if (document.activeElement?.closest(".nav")) {
    chaptersButton.value?.focus()
  }
  drawerOpen.value = false
}
function toggleGuide(name: keyof typeof guides) {
  const opening = !navigationVisible.value || !guides[name]
  guides[name] = opening
  if (!navigationVisible.value) openDrawer()
  if (name === "legend") localStorage.setItem("em.legend", opening ? "open" : "closed")
  // On short screens, reveal the requested guide without scrolling the chapters.
  nextTick(() => {
    const area = guideArea.value
    if (!area) return
    const panel = area.querySelector<HTMLElement>(`#${name}`)
    area.scrollTop = panel?.offsetTop ?? 0
  })
}
const shortcutsControl = { key: "S", label: "Shortcuts", run: () => toggleGuide("shortcuts") }
const legendControl = { key: "L", label: "Legend", run: () => toggleGuide("legend") }
const controls = [...zoomControls, legendControl, shortcutsControl]

const drawn = computed(() => (model.value ? layout(model.value, measure) : null))
const flagged = computed(() => drawn.value?.columns.filter((col) => col.messages.length) ?? [])
const notes = computed(() => (drawn.value ? modelNotes(drawn.value) : []))
const selectedBox = computed(() => (drawn.value && boxOf(drawn.value, picked.value)) ?? null)
const selectedColumn = computed(() => {
  const sel = picked.value
  return sel && drawn.value?.columns[sel.column] ? drawn.value.columns[sel.column] : null
})
const path = computed(() =>
  crumbs(model.value?.name ?? "Event model", drawn.value, selection.value),
)

// The selection lives in the URL hash, so Back works and every view is a link.
function go(sel: Selection | null, options: { push?: boolean; zoom?: boolean } = {}) {
  const hash = hashOf(sel)
  const leavingNav = drawerOpen.value && document.activeElement?.closest(".nav")
  const following = hash !== hashOf(selection.value) && document.activeElement?.closest(".detail")
  if (sel !== null && drawerOpen.value) closeDrawer()
  previewColumn.value = null
  previewConnection.value = null
  selection.value = sel
  if (options.push !== false && hash !== location.hash) {
    history.replaceState({ position: canvas.value?.position() }, "")
    history.pushState(null, "", hash || location.pathname)
  }
  if (options.zoom) nextTick(() => canvas.value?.fit(scope.value))
  // Keep keyboard focus in context when the activating button disappears.
  if (sel !== null && (following || leavingNav)) {
    nextTick(() =>
      document.querySelector<HTMLElement>(".detail h2")?.focus({ preventScroll: true }),
    )
  }
}
function selectChapter(chapter: number) {
  go({ chapter }, { zoom: true })
}
function step(delta: number) {
  const columns = drawn.value?.columns ?? []
  if (columns.length === 0) return
  // From a chapter, or from nothing the whole board, → steps to its first slice and ← to its last.
  const sel = scope.value
  const inside =
    sel && "chapter" in sel ? columns.filter((c) => c.chapter === sel.chapter) : columns
  const edge = (delta > 0 ? inside[0] : inside.at(-1))?.index ?? 0
  const current = picked.value?.column ?? edge - delta
  const column = Math.min(columns.length - 1, Math.max(0, current + delta))
  const origin = document.activeElement?.closest(".chapters, .canvas")
  go({ column }, { zoom: true })
  if (origin && (!compact.value || origin.matches(".canvas"))) {
    nextTick(() => {
      const target = origin.querySelector<HTMLElement | SVGElement>(
        "[aria-current], .slice-head.selected",
      )
      target?.focus({ preventScroll: true })
    })
  }
}
function stepMark(kind: "error" | "warning", delta: 1 | -1) {
  if (!drawn.value) return
  const at = selection.value === "model" ? "model" : (picked.value?.column ?? null)
  const next = nextMark(drawn.value, kind, at, delta)
  if (next === "model") go("model")
  else if (next !== undefined) go({ column: next }, { zoom: true })
}
function pick(box: Box) {
  go({ column: box.column, kind: box.kind, name: box.name }, { zoom: true })
}
function follow(canonical: string) {
  const box = drawn.value?.boxes.find((b) => b.id === canonical)
  if (box) pick(box)
}
// An exported page carries the model in a script tag: no server, no feed.
const embedded = document.getElementById("model")
const snapshot = embedded !== null

// The last good model stays on screen while the error shows above it.
let loaded = false
async function refresh() {
  if (embedded) {
    model.value = read(JSON.parse(embedded.textContent ?? "null") as Feed)
    go(fromHash(location.hash), { push: false, zoom: !loaded })
    loaded = true
    return
  }
  const res = await fetch("/model.json", { cache: "no-store" })
  if (res.ok) {
    model.value = read((await res.json()) as Feed)
    error.value = null
    go(fromHash(location.hash), { push: false, zoom: !loaded })
    loaded = true
  } else {
    error.value = await res.text()
  }
}

let feed: EventSource | undefined
function onPop(event: PopStateEvent) {
  const position = event.state?.position
  go(fromHash(location.hash), { push: false, zoom: !position })
  if (position) nextTick(() => canvas.value?.restore(position))
}
function onKey(e: KeyboardEvent) {
  if (
    e.target instanceof HTMLElement &&
    (e.target.isContentEditable ||
      e.target.matches("input:not([type=radio]), textarea, select") ||
      (e.target.matches("input[type=radio]") && e.key.startsWith("Arrow")))
  )
    return
  if (e.key === "Tab") keyed.value = true
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const key = e.key.toUpperCase()
  const action = controls.find(
    (control) => control.key === key || ("alternate" in control && control.alternate === key),
  )
  // Left and right move between slices; up and down trace connections on a focused card.
  if (action) {
    if (!e.repeat || action.key !== "F") action.run()
  } else if (e.key === "ArrowRight") step(1)
  else if (e.key === "ArrowLeft") step(-1)
  else if (key === "E") stepMark("error", e.shiftKey ? -1 : 1)
  else if (key === "W") stepMark("warning", e.shiftKey ? -1 : 1)
  else if (e.key === "Escape" && selection.value !== null) go(null)
  else return
  e.preventDefault()
  keyed.value = true
}
// A real move: the browser also sends moves of none when the canvas slides under a resting pointer.
function onMove(e: PointerEvent) {
  if (e.movementX || e.movementY) keyed.value = false
}
onMounted(() => {
  refresh()
  if (!snapshot) {
    feed = new EventSource("/events")
    // A reconnected feed may have missed a save, so reload.
    feed.onopen = () => {
      if (live.value === false && loaded) void refresh()
      live.value = true
    }
    feed.onerror = () => {
      live.value = false
    }
    feed.onmessage = () => refresh()
  }
  breakpoint.addEventListener("change", resetNavigation)
  window.addEventListener("keydown", onKey)
  window.addEventListener("pointermove", onMove)
  window.addEventListener("popstate", onPop)
})
onUnmounted(() => {
  feed?.close()
  breakpoint.removeEventListener("change", resetNavigation)
  window.removeEventListener("keydown", onKey)
  window.removeEventListener("pointermove", onMove)
  window.removeEventListener("popstate", onPop)
})
</script>

<template>
  <div class="app" :class="{ keyed }">
    <pre hidden>{{ sansLicense }}{{ monoLicense }}</pre>
    <!-- Arrowheads, once for every drawing: the canvas and the opened slice. -->
    <svg class="markers" aria-hidden="true">
      <defs>
        <marker v-for="(state, id) in { arrow: '', 'arrow-lit': 'lit', 'arrow-dim': 'dim' }"
          :id="id" :key="id" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse"
          :markerWidth="ARROWHEAD" :markerHeight="ARROWHEAD" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" class="arrow" :class="state" />
        </marker>
      </defs>
    </svg>
    <header class="top">
      <h1 class="crumbs">
        <template v-for="(crumb, i) in path" :key="crumb.level">
          <span v-if="i > 0" class="sep" aria-hidden="true">›</span>
          <span v-if="i === 0" class="model-home">
            <button type="button" title="Return to the model overview" @click="go(null, { zoom: true })"><span>{{ crumb.text }}</span></button>
            <button type="button" class="notes-button" title="Model notes and checks" aria-label="Model notes and checks" @click="go('model')">
              <Mark :mark="notes[0]?.kind ?? (drawn?.model.mark ? undefined : 'info')" />
              <Mark :mark="drawn?.model.mark" />
            </button>
          </span>
          <button v-else-if="i < path.length - 1" type="button" :title="crumb.text" @click="go(crumb.to, { zoom: true })">{{ crumb.text }}</button>
          <span v-else :title="crumb.text">{{ crumb.text }}</span>
        </template>
      </h1>
      <span v-if="model?.description && selection !== 'model'" class="description" :title="model.description">{{ model.description }}</span>
      <span class="status" role="status">
        <span class="dot" :class="{ off: !live || snapshot, error: error !== null }" aria-hidden="true"></span>
        <span :class="{ 'status-label': (live || snapshot) && !error }">{{ error !== null ? "Model didn't load" : snapshot ? "Exported copy" : live ? "Live" : "Disconnected" }}</span>
      </span>
      <ThemeSwitch />
    </header>
    <div v-if="drawn && compact" class="zoom" role="group" aria-label="Canvas controls">
      <button type="button" ref="chaptersButton" class="control" :aria-expanded="drawerOpen" @click="drawerOpen ? closeDrawer() : openDrawer()">
        <Icon name="chapters" />Chapters
      </button>
      <ShortcutButton v-for="control in zoomControls" :key="control.key" :control="control">
        <Icon v-if="control.icon" :name="control.icon" />
        <template v-else>{{ canvas?.percent }}%</template>
      </ShortcutButton>
    </div>
    <pre v-if="error !== null" class="error" role="alert">{{ error }}</pre>
    <main class="body">
      <button v-if="drawn && drawerOpen" type="button" class="scrim" tabindex="-1" aria-label="Close navigation" @click="closeDrawer" />
      <Nav v-if="drawn" v-model:preview="previewColumn" v-show="navigationVisible" :overview="canvas?.level === 'overview'" :layout="drawn" :selected="selection" @select="(column: number) => go({ column }, { zoom: true })" @chapter="selectChapter">
        <section class="reference" aria-label="Reference">
          <div class="reference-controls">
            <ShortcutButton :control="legendControl" :aria-expanded="guides.legend">
              <Icon name="legend" />{{ legendControl.label }}
            </ShortcutButton>
            <ShortcutButton :control="shortcutsControl" :aria-expanded="guides.shortcuts">
              <Icon name="keyboard" />{{ shortcutsControl.label }}
            </ShortcutButton>
          </div>
          <div v-if="guides.legend || guides.shortcuts" ref="guideArea" class="guides">
            <Legend v-if="guides.legend" id="legend" role="region" aria-label="Legend" :layout="drawn" :data-level="canvas?.level" :highlighted-read="canvas?.highlightedRead ?? false" />
            <section v-if="guides.shortcuts" id="shortcuts" class="keys panel" aria-label="Shortcuts">
              <dl aria-label="Navigation">
                <dt><kbd aria-label="Left arrow"><Icon name="left" /></kbd><kbd aria-label="Right arrow"><Icon name="right" /></kbd></dt><dd>Move between slices</dd>
                <dt><kbd aria-label="Up arrow"><Icon name="up" /></kbd><kbd aria-label="Down arrow"><Icon name="down" /></kbd></dt><dd>Trace from focused card</dd>
                <dt><kbd>Esc</kbd></dt><dd>Deselect</dd>
              </dl>
              <dl aria-label="Checks">
                <template v-for="(label, key) in { E: 'error', W: 'warning' }" :key="key">
                  <dt><kbd>{{ key }}</kbd><kbd :aria-label="'Shift + ' + key"><Icon name="shift" />{{ key }}</kbd></dt>
                  <dd>Next/previous {{ label }}</dd>
                </template>
              </dl>
              <dl aria-label="Zoom">
                <template v-for="control in zoomControls" :key="control.key">
                  <dt><kbd>{{ control.key }}</kbd><kbd v-if="'alternate' in control">{{ control.alternate }}</kbd></dt><dd>{{ control.label }}</dd>
                </template>
              </dl>
            </section>
          </div>
        </section>
      </Nav>
      <Canvas
        ref="canvas"
        :inert="drawerOpen"
        v-if="drawn && model"
        :layout="drawn"
        :selected="scope"
        :selected-box="selectedBox?.id ?? null"
        :keyed="keyed"
        v-model:preview="previewColumn"
        :connection="previewConnection"
        @select-card="pick"
        @select-slice="go({ column: $event }, { zoom: true })"
        @select-chapter="selectChapter"
        @link="follow"
        @clear="go(null)"
      />
      <div v-else class="empty">Waiting for the model…</div>
      <Detail
        v-if="selectedColumn && drawn && model"
        :box="selectedBox"
        :inert="drawerOpen"
        :column="selectedColumn"
        :layout="drawn"
        :model="model"
        @close="go(null)"
        @preview="previewConnection = $event"
        @goto="(column: number) => go({ column }, { zoom: true })"
        @link="follow"
      />
      <Inspector v-else-if="selection === 'model' && drawn" kind="model" :inert="drawerOpen" @close="go(null)">
        <template #title>{{ model?.name }}</template>
        <p v-if="model?.description">{{ model.description }}</p>
        <SidebarSection heading="Checks">
          <Messages :messages="drawn.model.messages" :boxes="drawn.boxes" />
          <section v-for="col in flagged" :key="col.index" class="todo">
            <h4><button type="button" class="named link" @click="go({ column: col.index }, { zoom: true })">{{ col.title }}</button></h4>
            <Messages :messages="col.messages" :boxes="drawn.boxes" />
          </section>
          <p v-if="!drawn.model.mark && !flagged.length">No errors or warnings.</p>
        </SidebarSection>
        <SidebarSection v-if="notes.length" heading="Notes">
          <Annotation v-for="(note, i) in notes" :key="i" :note="note">
            <button class="named link" type="button" @click="go(note.to, { zoom: true })">{{ note.subject }}</button>
          </Annotation>
        </SidebarSection>
      </Inspector>
    </main>
  </div>
</template>
