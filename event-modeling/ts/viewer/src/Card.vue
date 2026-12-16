<script setup lang="ts">
import { computed } from "vue"
import { words } from "../../src/types.ts"
import Fit from "./Fit.vue"
import Icon from "./Icon.vue"
import {
  type Box,
  BUTTON_H,
  cardHeader,
  FIRST_CARD_LABEL,
  face,
  firstCardLabel,
  ICON_SIZE,
  INPUT_H,
  KIND,
  LINK_SIZE,
  LINK_SPACE,
  MARK_R,
  MIN_NAME_WIDTH,
  NOTE_GAP,
  PAD,
  TABLE_PAD,
  type zoomLevel,
} from "./layout.ts"
import Mark from "./Mark.vue"
import { measure } from "./measure.ts"

const props = defineProps<{ box: Box; level: ReturnType<typeof zoomLevel>; scale: number }>()
defineEmits<{ link: [canonical: string]; pick: [] }>()

/** Where each line stands: the one rule that also sizes the card. */
const at = computed(() => face(props.box))
const header = computed(() => cardHeader(props.box, props.scale))
/** The room a key field leaves its `KEY` tag, and a gap before it. */
const keyW = measure("KEY", "tag") + 10
</script>

<template>
  <g
    class="card"
    :class="[box.kind, { compact: box.compact }]"
    :transform="`translate(${box.x} ${box.y})`"
    role="button"
    tabindex="0"
    :aria-label="`${KIND[box.kind]} ${words(box.name)}${box.notes ? ', has notes' : ''}${box.mark === 'error' ? ', has an error' : box.mark ? ', unfinished' : ''}`"
    @keydown.space.prevent.stop="$emit('pick')"
    @keydown.enter.stop="$emit('pick')"
  >
    <title>{{ KIND[box.kind] }} · {{ words(box.name) }}</title>
    <path v-if="box.notes?.length && level === 'detail'" class="tether" :d="`M${box.w} 16h${NOTE_GAP}`" />
    <rect class="shape" :width="box.w" :height="box.h" />
    <g
      v-if="level === 'detail' || (level === 'names' && box.w * scale >= MIN_NAME_WIDTH)"
      :transform="`translate(0 ${header.y}) scale(${1 / scale})`"
    >
      <Icon v-if="header.icon" :name="box.kind" :x="PAD * scale" :y="-header.icon / 2" :width="header.icon" :height="header.icon" />
      <text class="title" :class="header.font" :text-anchor="header.icon ? 'start' : 'middle'">
        <tspan v-for="(line, i) in box.title" :key="i" :x="header.x" :dy="i === 0 ? 0 : header.line">{{ line }}</tspan>
      </text>
    </g>
    <template v-if="level === 'detail'">
      <Mark :mark="box.mark" :at="[box.w - PAD - MARK_R - (box.canonical ? LINK_SPACE : 0), header.y]" />
      <Fit v-if="at.detail !== undefined" class="subtitle" :text="box.detail ?? ''" :room="box.w - 2 * PAD" font="detail" :x="PAD" :y="at.detail" />

      <!-- A screen is a wireframe: inputs, a button, a table. -->
      <g v-for="input in at.inputs" :key="input.y" class="input" :transform="`translate(${PAD} ${input.y})`">
        <rect :width="box.w - 2 * PAD" :height="INPUT_H - 5" />
        <Fit :text="input.text" :room="box.w - 38" font="input" :x="7" :y="12" />
      </g>
      <g v-if="at.button !== undefined" class="button" :transform="`translate(${PAD} ${at.button})`">
        <rect :width="box.w - 2 * PAD" :height="BUTTON_H - 8" />
        <Fit text-anchor="middle" :text="words(box.button ?? '')" :room="box.w - 36" font="button" :x="(box.w - 2 * PAD) / 2" :y="14" />
      </g>
      <g v-if="at.table !== undefined" class="table" :transform="`translate(${PAD} ${at.table})`">
        <rect class="head" :width="box.w - 2 * PAD" :height="16" />
        <Fit
          v-for="col in box.tableColumns ?? []"
          :key="col.name"
          class="col"
          :text="col.name"
          :room="col.w - TABLE_PAD"
          font="table"
          :x="col.x + TABLE_PAD / 2"
          :y="11"
        />
        <template v-for="r in box.tableRows ?? 2" :key="r">
          <line :x1="0" :x2="box.w - 2 * PAD" :y1="16 + r * 14" :y2="16 + r * 14" />
          <rect
            v-for="col in box.tableColumns ?? []"
            :key="col.name"
            class="cell"
            :x="col.x + TABLE_PAD / 2"
            :y="16 + (r - 1) * 14 + 5"
            :width="Math.max(8, col.w - TABLE_PAD - 2)"
            height="4"
          />
        </template>
        <text v-if="box.tableMore" class="more" text-anchor="end" :x="box.w - 2 * PAD - TABLE_PAD / 2" :y="11">
          +{{ box.tableMore }}
        </text>
      </g>

      <line v-if="at.divider !== undefined" class="divider" :x1="PAD" :x2="box.w - PAD" :y1="at.divider" :y2="at.divider" />
      <template v-for="f in at.fields" :key="f.y">
        <Fit
          class="field"
          :class="{ key: box.keys.includes(f.text) }"
          :text="f.text"
          :room="box.w - 2 * PAD - (box.keys.includes(f.text) ? keyW + 4 : 0)"
          :font="box.keys.includes(f.text) ? 'key' : 'field'"
          :x="PAD"
          :y="f.y"
        />
        <g v-if="box.keys.includes(f.text)" class="key-mark" :transform="`translate(${box.w - PAD - keyW} ${f.y})`">
          <rect :width="keyW" y="-11" height="14" />
          <text text-anchor="middle" :x="keyW / 2">KEY</text>
        </g>
      </template>

      <g
        v-if="box.canonical"
        class="link"
        role="link"
        tabindex="0"
        :aria-label="firstCardLabel(box)"
        :transform="`translate(${box.w - PAD - ICON_SIZE / 2} ${header.y})`"
        @click.stop="$emit('link', box.canonical)"
        @keydown.space.prevent.stop="$emit('link', box.canonical)"
        @keydown.enter.stop="$emit('link', box.canonical)"
      >
        <title>{{ FIRST_CARD_LABEL }}</title>
        <rect :x="-LINK_SIZE / 2" :y="-LINK_SIZE / 2" :width="LINK_SIZE" :height="LINK_SIZE" />
        <Icon name="first" :x="-ICON_SIZE / 2" :y="-ICON_SIZE / 2" />
      </g>
    </template>
  </g>
</template>
