<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { words } from "../../src/types.ts"
import Card from "./Card.vue"
import Fit from "./Fit.vue"
import { identifiers } from "./identifiers.ts"
import {
  ARROWHEAD,
  BAND_GAP,
  type Box,
  CHAPTER_H,
  cameraMove,
  cardLevel,
  chapterBand,
  fitLines,
  fitTo,
  gutter,
  nameHeight as headingHeight,
  isSlice,
  KIND,
  LABEL_W,
  LANE_FADE,
  type Layout,
  LINE_SPACING,
  labelScales,
  layoutForView,
  NAME_H,
  type NoteTarget,
  noteBadges,
  outside,
  polyline,
  RELATION,
  type Row,
  type Scope,
  SLICE_INSET,
  sliceHeader,
  summaryDrawing,
  touches,
  usedLanes,
  type View,
  zoomAt,
  zoomLevel,
} from "./layout.ts"
import Mark from "./Mark.vue"
import { measure, token } from "./measure.ts"
import Sticky from "./Sticky.vue"

const props = defineProps<{
  layout: Layout
  /** The selected slice or chapter. */
  selected: Scope | null
  selectedBox: string | null
  keyed: boolean
  connection: string | null
}>()
const emit = defineEmits<{
  selectNote: [note: NoteTarget]
  selectCard: [box: Box]
  selectSlice: [column: number]
  selectChapter: [chapter: number]
  link: [canonical: string]
  clear: []
}>()

const el = ref<HTMLDivElement | null>(null)
const view = ref<View>({ x: 0, y: 0, k: 1 })
// Panning at a fixed zoom must not remeasure and redraw the summary cards.
const scaleFactor = computed(() => view.value.k)
const level = computed(() => zoomLevel(scaleFactor.value))
const cards = computed(() => cardLevel(view.value))
// The board scales under its labels. The headers share screen coordinates
// at small scales so that neither has to compete with the first lane.
const scales = computed(() => labelScales(scaleFactor.value, cards.value))
const nameHeight = computed(() => headingHeight(scaleFactor.value))
const nameTop = computed(() => props.layout.nameY + NAME_H - nameHeight.value / scales.value.label)
const duration = Number(token("--navigation-ms"))
const travelling = ref(false)
const viewport = ref({ w: 0, h: 0 })
let frame = 0
function stop() {
  cancelAnimationFrame(frame)
  travelling.value = false
}

const dragging = ref(false)
const hoverColumn = defineModel<number | null>("preview", { required: true })
const selectedColumn = computed(() =>
  props.selected && "column" in props.selected ? props.selected.column : null,
)

// Resize the fitted view with its container until the reader pans or zooms.
let fitted: Scope | null | undefined = props.selected
function refit(smooth = false) {
  const box = el.value?.getBoundingClientRect()
  if (!box?.width || !box.height) return
  const size = { w: box.width, h: box.height }
  const resized = size.w !== viewport.value.w || size.h !== viewport.value.h
  if (resized) viewport.value = size
  if (fitted === undefined || (!smooth && !resized)) return
  stop()
  const next = fitTo(props.layout, fitted, size, measure)
  if (!next) return
  if (!smooth || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    view.value = next
    return
  }
  const current = view.value
  if (next.x === current.x && next.y === current.y && next.k === current.k) {
    view.value = next
    return
  }
  const start = performance.now()
  travelling.value = true
  const tick = (now: number) => {
    const t = (now - start) / duration
    view.value = cameraMove(current, next, t)
    if (t < 1) frame = requestAnimationFrame(tick)
    else travelling.value = false
  }
  frame = requestAnimationFrame(tick)
}
const observer = new ResizeObserver(() => refit())
onMounted(() => {
  if (el.value) observer.observe(el.value)
  refit()
})
onUnmounted(() => {
  stop()
  clearTrace()
  observer.disconnect()
})

// Explicit Fit stays active while browsing slices. Opening a card or chapter drills in.
let beforeFit: ReturnType<typeof position> | undefined
watch(
  () => props.selected,
  (selection) => {
    if (selection) return
    beforeFit = undefined
    // Leave keyboard navigation on the canvas without highlighting the former selection.
    const active = document.activeElement
    if (active instanceof SVGElement && el.value?.contains(active)) {
      active.ownerSVGElement?.focus({ preventScroll: true })
    }
  },
)
function fitSelection(scope: Scope | null) {
  if (beforeFit && isSlice(scope)) {
    beforeFit = { scope: { ...scope } }
    return
  }
  fit(scope)
}
function toggleFit() {
  if (beforeFit) return restorePosition(beforeFit)
  const previous = position()
  fit()
  beforeFit = previous
}
function fit(scope: Scope | null = null) {
  beforeFit = undefined
  fitted = scope
  hovered.value = null
  hoverColumn.value = null
  refit(true)
}
// Fitted selections adapt to a resized window. A manual pan or zoom has its own position.
function position() {
  return fitted === undefined ? { ...view.value } : { scope: fitted && { ...fitted } }
}
function restorePosition(saved: ReturnType<typeof position>) {
  if ("scope" in saved) return fit(saved.scope)
  moveTo(saved)
}
function moveTo(next: typeof view.value) {
  beforeFit = undefined
  stop()
  fitted = undefined
  view.value = next
}
function pan(dx: number, dy: number) {
  if (dx || dy) moveTo({ ...view.value, x: view.value.x + dx, y: view.value.y + dy })
}

// Titles reflow as cards switch between overview, names and full detail.
// Keep the same relative position inside the rendered card across that change.
function zoomTo(k: number, px: number, py: number) {
  const current = view.value
  const x = (px - current.x) / current.k
  const y = (py - current.y) / current.k
  const boxes = drawing.value.boxes
  const index = boxes.findIndex((b) => within(x, b) && y >= b.y && y < b.y + b.h)
  moveTo(zoomAt(props.layout, current, k, px, py))
  const before = boxes[index]
  const after = drawing.value.boxes[index]
  if (before && after) view.value.y = py - k * (after.y + ((y - before.y) / before.h) * after.h)
}
function zoom(factor?: number) {
  const box = el.value?.getBoundingClientRect()
  if (box) zoomTo(factor ? scale(factor) : 1, box.width / 2, box.height / 2)
}
function scale(factor: number) {
  // A large board may already fit below the usual zoom range.
  const floor = Math.min(0.1, view.value.k)
  return Math.min(3, Math.max(floor, view.value.k * factor))
}
let last: { id: number; x: number; y: number } | null = null
let moved = false
function down(e: PointerEvent) {
  if (last || e.button !== 0 || !(e.target instanceof Element)) return
  if (travelling.value) moveTo(view.value)
  // Keep the original click target even when the pointer crosses the canvas boundary.
  e.target.setPointerCapture(e.pointerId)
  last = { id: e.pointerId, x: e.clientX, y: e.clientY }
  moved = false
  dragging.value = true
}
/** A point on the screen as a point on the board. */
function at(e: MouseEvent) {
  const box = el.value?.getBoundingClientRect()
  return {
    x: (e.clientX - (box?.left ?? 0) - view.value.x) / view.value.k,
    y: (e.clientY - (box?.top ?? 0) - view.value.y) / view.value.k,
  }
}
const within = (x: number, c: { x: number; w: number }) => x >= c.x && x < c.x + c.w
function columnAt(e: MouseEvent): number | null {
  const { x } = at(e)
  return props.layout.columns.find((c) => within(x, c))?.index ?? null
}
function move(e: PointerEvent) {
  if (!last) {
    if (travelling.value || !(e.movementX || e.movementY)) return
    const edge = e.target instanceof SVGPathElement ? e.target.dataset.edge : undefined
    pointAt(edge === undefined ? null : Number(edge))
    hoverColumn.value = trace.value === null ? columnAt(e) : null
    return
  }
  if (last.id !== e.pointerId) return
  const dx = e.clientX - last.x
  const dy = e.clientY - last.y
  if (!moved && Math.abs(dx) + Math.abs(dy) <= 2) return
  moved = true
  pan(dx, dy)
  last.x = e.clientX
  last.y = e.clientY
}
function up(e: PointerEvent) {
  if (last?.id !== e.pointerId) return
  last = null
  dragging.value = false
}
function leave() {
  clearTrace()
  hoverColumn.value = null
}
/** The slice whose column a point below the slice names is in, empty space included. */
function sliceAt(e: MouseEvent): number | null {
  return at(e).y >= nameTop.value ? columnAt(e) : null
}
// A click selects what is under it: above the slice names a chapter, below them a slice, anywhere
// in its column; a card selects itself. Nothing there clears the selection.
function click(e: MouseEvent) {
  const { x, y } = at(e)
  const chapter = props.layout.chapters.findIndex((c) => c.title && within(x, c))
  const column = sliceAt(e)
  if (bandsVisible.value && y < nameTop.value && chapter >= 0) emit("selectChapter", chapter)
  else if (column !== null) emit("selectSlice", column)
  else emit("clear")
}
function wheel(e: WheelEvent) {
  e.preventDefault()
  if (e.ctrlKey || e.metaKey) {
    const box = el.value?.getBoundingClientRect()
    if (!box) return
    const px = e.clientX - box.left
    const py = e.clientY - box.top
    zoomTo(scale(1 - e.deltaY * 0.01), px, py)
  } else {
    pan(-e.deltaX, -e.deltaY)
  }
}

// Keyboard focus and pointer hover preview a connection without changing selection.
const hovered = ref<Box | null>(null)
const focused = ref<Box | null>(null)
const activeChapter = computed(() => {
  const target = (props.keyed && focused.value) || props.selected
  if (!target) return null
  return "chapter" in target ? target.chapter : props.layout.columns[target.column]?.chapter
})
const preview = computed(() => (props.keyed ? focused.value : hovered.value))
// Let the pointer cross neighboring routes without flashing each of them.
const hoverDelay = Number(token("--fast-ms"))
const trace = ref<number | null>(null)
let pointed: number | null = null
let timer: number | undefined
function clearTrace() {
  window.clearTimeout(timer)
  pointed = null
  trace.value = null
}
function pointAt(index: number | null) {
  if (pointed === index && (index !== null || trace.value === null)) return
  clearTrace()
  if (index === null) return
  pointed = index
  timer = window.setTimeout(() => {
    trace.value = index
    hoverColumn.value = null
  }, hoverDelay)
}

watch([view, dragging, focused, () => props.layout], clearTrace)
watch(
  () => props.keyed,
  (keyed) => {
    if (keyed) clearTrace()
  },
)

function traceNext(box: Box, direction: number) {
  const indices = props.layout.edges.flatMap((e, i) => (touches(e, box.id) ? [i] : []))
  if (!indices.length) return
  const current = trace.value === null ? -1 : indices.indexOf(trace.value)
  const start = current < 0 ? (direction > 0 ? -1 : 0) : current
  trace.value = indices[(start + direction + indices.length) % indices.length] ?? null
}

const traced = computed(() => (trace.value === null ? undefined : props.layout.edges[trace.value]))
const traceLabel = computed(() => {
  const edge = traced.value
  if (!edge) return ""
  const name = (id: string) => words(props.layout.boxes.find((b) => b.id === id)?.name ?? "")
  return `${name(edge.from)} ${RELATION[edge.relation][0].toLowerCase()} ${name(edge.to)}`
})
const lit = computed(() => {
  if (traced.value && trace.value !== null) {
    const ends = new Set([traced.value.from, traced.value.to])
    return { named: ends, cards: ends, edges: new Set([trace.value]) }
  }
  const target =
    preview.value ??
    props.layout.boxes.find((b) => b.id === (props.connection ?? props.selectedBox))
  // A slice and its arrows share one set of endpoints. Only explicitly targeted cards get rings.
  if (!target && selectedColumn.value === null) return null
  const ids = new Set<string>()
  if (!target) {
    for (const b of props.layout.boxes) if (b.column === selectedColumn.value) ids.add(b.id)
  } else if (preview.value) {
    // Hovering a declaration also reveals its repeats.
    for (const b of props.layout.boxes)
      if (b.kind === target.kind && b.name === target.name) ids.add(b.id)
  } else ids.add(target.id)
  const cards = new Set(ids)
  const edges = new Set<number>()
  // A prior event in a specification may have no direct edge to the selected card.
  const selected = props.selectedBox
  const endpoint =
    selected &&
    target &&
    !preview.value &&
    target.id !== selected &&
    props.layout.edges.some((e) => touches(e, selected) && touches(e, target.id))
      ? selected
      : null
  props.layout.edges.forEach((edge, i) => {
    if (!ids.has(edge.from) && !ids.has(edge.to)) return
    if (endpoint && !touches(edge, endpoint)) return
    edges.add(i)
    cards.add(edge.from)
    cards.add(edge.to)
  })
  if (endpoint && edges.size) ids.add(endpoint)
  return { named: target ? ids : new Set<string>(), cards, edges }
})

const outsideChapter = computed(() => {
  const sel = props.selected
  return sel && "chapter" in sel ? outside(props.layout, sel.chapter) : new Set<number>()
})

// Keep the trigger’s stream legible even when its card is offscreen.
const used = computed(() => (props.selected ? usedLanes(props.layout, props.selected) : null))

function edgeClass(i: number) {
  if (!lit.value) return { dim: outsideChapter.value.has(i), lit: false }
  return { lit: lit.value.edges.has(i), dim: !lit.value.edges.has(i) }
}
const highlightedRead = computed(() =>
  props.layout.edges.some((edge, i) => edge.dashed && edgeClass(i).lit),
)

// The card and every incoming arrow must agree on the width of the painted outline.
const stroke = {
  normal: Number(token("--card-stroke")),
  lit: Number(token("--card-stroke-lit")),
  selected: Number(token("--card-stroke-selected")),
  focus: Number(token("--focus-stroke")),
}
function outlineWidth(id: string) {
  if (focused.value?.id === id && document.activeElement?.matches(".card:focus-visible"))
    return stroke.focus
  if (id === props.selectedBox) return stroke.selected
  return lit.value?.named.has(id) ? stroke.lit : stroke.normal
}
function arrowInset(id: string) {
  // Summary outlines stay at screen size as the drawing shrinks.
  const scale = cards.value === "detail" ? 1 : scaleFactor.value
  return (ARROWHEAD + outlineWidth(id) / scale) / 2
}

function cardClass(b: Box) {
  const state = { selected: b.id === props.selectedBox, lit: false, dim: false }
  if (lit.value) {
    state.lit = lit.value.named.has(b.id)
    state.dim = !lit.value.cards.has(b.id)
  }
  return state
}
const outlineRadius = Number.parseFloat(token("--radius"))
const board = computed(() =>
  layoutForView(
    props.layout,
    view.value,
    viewport.value.w,
    outlineRadius + stroke.focus / (2 * scaleFactor.value),
  ),
)
const drawing = computed(() =>
  cards.value === "names" ? summaryDrawing(board.value, scales.value.label, measure) : board.value,
)
// The SVG is clipped, so the browser cannot scroll an offscreen Tab stop
// into view. Pan just far enough to clear the pinned labels and focus ring.
function reveal(event: FocusEvent) {
  const target = event.target
  if (target === event.currentTarget) return
  if (!(target instanceof SVGElement) || !target.matches(":focus-visible") || !el.value) return
  // Arrow keys focus the destination before its first frame. Panning to its
  // old position would cancel the fit. Tab still reveals other headings.
  if (fitted !== undefined && target.matches(".slice-head.selected")) return
  const viewport = el.value.getBoundingClientRect()
  const rect = target.getBoundingClientRect()
  const left = viewport.left + Math.min(gutter(view.value.k), viewport.width / 2) + 4
  const shift = (start: number, end: number, min: number, max: number) =>
    start < min || end - start > max - min ? min - start : Math.min(0, max - end)
  const dx = shift(rect.left, rect.right, left, viewport.right - 4)
  const dy = shift(rect.top, rect.bottom, viewport.top + 4, viewport.bottom - 4)
  if (!dx && !dy) return
  pan(dx, dy)
}

const ids = computed(() => identifiers(props.layout))
// Header positions are in label coordinates, independent of the board's zoom.
const visible = computed(() => {
  const { x, k } = view.value
  const ratio = scales.value.label / k
  return { left: (gutter(k) - x) * ratio, right: (viewport.value.w - x) * ratio }
})
const heads = computed(() =>
  props.layout.columns.map((col) => {
    const id = ids.value.slices[col.index] ?? ""
    const idWidth = measure(id, "slice")
    const header = sliceHeader(
      col,
      scales.value.label,
      outlineRadius,
      cards.value === "detail",
      idWidth,
    )
    // A partial identifier could point at a different slice.
    const compact = idWidth <= header.room ? id : ""
    const selected = selectedColumn.value === col.index
    const text = level.value === "overview" ? compact : col.title
    const font: "title" | "slice" = selected && level.value !== "overview" ? "title" : "slice"
    const center = (col.x + col.w / 2) * scales.value.label + header.textX
    const half = Math.min(header.room, measure(text, font)) / 2
    return { col, ...header, selected, font, text, left: center - half, right: center + half }
  }),
)

// A slice's header: the top of its outline, rounded above and square below, where the column goes on.
function head(x: number, y: number, w: number, r: number) {
  const h = nameHeight.value
  return `M${x} ${y + h} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} H${x + w - r} A${r} ${r} 0 0 1 ${x + w} ${y + r} V${y + h} Z`
}

// When the slice fills the viewport, keep the clipped chapter out of its top margin.
const bandY = computed(() => nameTop.value * scales.value.label - (CHAPTER_H + BAND_GAP))
const bandsVisible = computed(
  () => view.value.y + (view.value.k * bandY.value) / scales.value.label >= 0,
)

const bands = computed(() =>
  props.layout.chapters.map((chapter, i) =>
    chapterBand(
      chapter,
      scales.value.label,
      measure,
      ids.value.chapters[i],
      visible.value.left,
      visible.value.right,
    ),
  ),
)

/** A lane's name wraps in the label column as far as its lane is tall, its kind under it. */
const divider = computed(() => (view.value.focus ? 0 : 1))
const laneWidth = computed(() => gutter(scaleFactor.value) / scaleFactor.value)
const laneRoom = computed(() => (laneWidth.value - 16) * scales.value.label - 8)
const laneLines = (row: Row) => Math.max(1, Math.floor((row.h * scales.value.label - 45) / 15) + 1)
const drawnLines = (row: Row) =>
  fitLines(row.label, laneRoom.value, laneLines(row), (s) => measure(s, "lane")).length
const notes = computed(() =>
  cards.value === "detail"
    ? [...board.value.chapters, ...board.value.columns].flatMap((c) => c.notes ?? [])
    : noteBadges(board.value, drawing.value.boxes, scales.value.label, measure),
)
// Lane names stay at the viewport's left edge, so every lane is named wherever the canvas is panned.
const pin = computed(
  () => `translateX(${Math.max(LABEL_W - laneWidth.value, -view.value.x / view.value.k)}px)`,
)
const transform = computed(
  () => `translate(${view.value.x}px, ${view.value.y}px) scale(${view.value.k})`,
)

// Never display a zoom threshold before its content is visible.
defineExpose({
  position: () => ({ ...position(), beforeFit }),
  restore(saved: ReturnType<typeof position> & { beforeFit?: typeof beforeFit }) {
    const { beforeFit: previous, ...position } = saved
    restorePosition(position)
    beforeFit = previous
  },
  fit: fitSelection,
  toggleFit,
  zoom,
  level,
  highlightedRead,
  percent: computed(() => Math.floor((view.value.k + Number.EPSILON) * 100)),
})
</script>

<template>
  <div
    ref="el"
    class="canvas"
    :class="{ dragging }"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @lostpointercapture="up"
    @click.capture="moved && $event.detail && $event.stopPropagation()"
    @pointerleave="leave"
    @wheel="wheel"
  >
    <svg role="group" tabindex="-1" @focusin="reveal" :aria-label="`Event model canvas, ${layout.columns.length} slices`" @click="click">
      <defs>
        <!-- A lane name's backing ends in a fade, so the cards it cuts read as passing under it. -->
        <linearGradient id="pin-fade">
          <stop :offset="(laneWidth - 8) / (laneWidth + LANE_FADE)" />
          <stop offset="1" stop-opacity="0" />
        </linearGradient>
        <mask id="pin-mask" mask-type="alpha" maskContentUnits="objectBoundingBox">
          <rect width="1" height="1" fill="url(#pin-fade)" />
        </mask>
      </defs>
      <g class="world" :class="{ travelling }" :data-level="cards" :style="{ transform }">
        <rect class="page" :x="0" :y="0" :width="layout.width" :height="board.height" />
        <g v-for="row in board.rows" :key="row.id">
          <rect class="lane" :class="row.kind" :x="0" :y="row.y" :width="layout.width" :height="row.h" />
          <line class="lane-line" :x1="0" :x2="layout.width" :y1="row.y" :y2="row.y" />
        </g>
        <line class="lane-line" :x1="0" :x2="layout.width" :y1="board.height" :y2="board.height" />

        <g v-for="{ col, width, radius, room, text, font, textX, mark, markX, selected, left, right } in heads" :key="col.index">
          <g
            class="slice-head"
            :class="{ selected: selected && !selectedBox, current: selected, hover: hoverColumn === col.index }"
            role="button"
            tabindex="0"
            :aria-label="level === 'overview' && text ? `Slice ${text} ${col.title}` : `Slice ${col.title}`"
            @keydown.space.prevent.stop="emit('selectSlice', col.index)"
            @keydown.enter.stop="emit('selectSlice', col.index)"
          >
            <g :transform="`translate(${col.x + col.w / 2} ${nameTop}) scale(${1 / scales.label})`">
              <title>{{ col.title }}</title>
              <path :d="head(-width / 2, 0, width, radius)" />
              <Fit
                v-if="text && left >= visible.left && right <= visible.right"
                text-anchor="middle"
                :text="text"
                :room="room"
                :font="font"
                :class="{ prominent: font === 'title' }"
                :lines="level === 'names' ? 3 : 1"
                centered
                :x="textX"
                :y="nameHeight / 2 + 4"
              />
              <Mark v-if="mark" :mark="col.mark" :at="[markX, nameHeight / 2]" />
            </g>
          </g>
          <!-- Above the header, so the header never cuts it. -->
          <rect
            class="slice-outline"
            :class="{ hover: hoverColumn === col.index && !(selected && selectedBox), selected: selected && !selectedBox }"
            :x="col.x + SLICE_INSET"
            :y="nameTop"
            :width="col.w - 2 * SLICE_INSET"
            :height="board.height - nameTop - 4"
            :rx="outlineRadius"
          />
        </g>

        <Sticky v-for="(note, i) in notes" :key="i" :sticky="note" :scale="scales.label" @open="emit('selectNote', note)" />

        <template v-for="(band, i) in bands" :key="i">
          <g
            v-if="band.title && band.room && bandsVisible"
            class="chapter"
            :class="{ selected: activeChapter === i }"
            :transform="`scale(${1 / scales.label}) translate(${band.x} ${bandY})`"
            @click.stop="emit('selectChapter', i)"
          >
            <title>{{ band.title }}</title>
            <rect :width="band.room" :height="CHAPTER_H" fill="transparent" />
            <line :x2="band.room" :y1="CHAPTER_H" :y2="CHAPTER_H" />
            <Fit
              v-if="band.font"
              :text="band.text"
              :room="band.room"
              :font="band.font"
              :class="{ summary: band.font === 'summary' }"
              :x="band.inset"
              :y="CHAPTER_H / 2"
              dominant-baseline="central"
            />
          </g>
        </template>

        <!-- Widen only the horizontal run. At crossings the closer target wins. -->
        <g v-if="board.trackSpacing > LINE_SPACING"
          :style="{ '--track-spacing': board.trackSpacing * scaleFactor + 'px' }" aria-hidden="true">
          <template v-for="(edge, i) in drawing.edges" :key="i">
            <path v-if="edge.track || edge.sideOffset !== undefined" class="track-target" :data-edge="i" :d="polyline(edge.track ? edge.points.slice(1, 3) : edge.points.slice(0, 2))" />
          </template>
        </g>
        <!-- Keep the visible lines above every route's larger pointer target. -->
        <g :style="{ '--track-spacing': LINE_SPACING * scaleFactor + 'px' }" aria-hidden="true">
          <path v-for="(edge, i) in drawing.edges" :key="i" class="edge-target"
            :data-edge="i" :d="polyline(edge.points)" />
        </g>
        <path
          v-for="(edge, i) in drawing.edges"
          :key="i"
          class="edge"
          :data-edge="i"
          :class="{ dashed: edge.dashed, ...edgeClass(i) }"
          :d="polyline(edge.points, arrowInset(edge.to))"
        />
        <Card
          v-for="box in drawing.boxes"
          :key="box.id"
          :box="box"
          :scale="scales.card"
          :level="cards"
          :class="cardClass(box)"
          :style="{ '--outline-width': outlineWidth(box.id) }"
          @click.stop="emit('selectCard', box)"
          @pick="emit('selectCard', box)"
          @link="emit('link', $event)"
          @pointermove="!travelling && !dragging && ($event.movementX || $event.movementY) && (hovered = box)"
          @keydown.up.exact.prevent="traceNext(box, -1)"
          @keydown.down.exact.prevent="traceNext(box, 1)"
          @focusin="focused = box"
          @focusout="focused = null"
          @pointerleave="hovered = null"
        />

        <g
          v-for="row in board.rows"
          :key="row.id"
          class="lane-name"
          :class="[row.kind, { idle: used && !used.has(row.id) }]"
          :style="{ transform: pin }"
        >
          <!-- Cover the divider too when offscreen cards can extend past a shortened lane. -->
          <rect class="lane-backing" :x="0" :y="row.y + divider" :width="laneWidth + LANE_FADE" :height="row.h - divider" mask="url(#pin-mask)" />
          <title>{{ row.label }}</title>
          <Fit
            v-if="row.label && row.h * scales.label >= 14"
            :transform="`translate(0 ${row.y}) scale(${1 / scales.label})`"
            class="lane-label"
            :text="row.label"
            :room="laneRoom"
            font="lane"
            :lines="level === 'detail' ? laneLines(row) : Math.max(1, Math.floor(row.h * scales.label / 15) - 1)"
            :x="8"
            :y="Math.min(20, row.h * scales.label / 2 + 4)"
          />
          <text v-if="row.sub && level === 'detail'" class="lane-kind" :transform="`translate(0 ${row.y}) scale(${1 / scales.label})`" :x="8" :y="37 + (drawnLines(row) - 1) * 15">
            {{ row.sub }}
          </text>
        </g>
      </g>
    </svg>
    <div role="status" :class="{ preview: traceLabel }">{{ traceLabel }}</div>
    <div v-if="!traceLabel && preview && level !== 'detail' && preview.id !== selectedBox" class="preview">
      <span class="kind" :class="preview.kind">{{ KIND[preview.kind] }}</span>
      <strong>{{ words(preview.name) }}</strong>
    </div>
  </div>
</template>
