// The layout over the example model: every slice is a column, every card lands
// in its lane, nothing overlaps, and every edge joins two cards that exist.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import type { Message, Source } from "../src/types.ts"
import { words } from "../src/types.ts"
import type { Board } from "../viewer/src/board.ts"
import {
  ARROWHEAD,
  actorOf,
  around,
  type Box,
  blocked,
  bounds,
  CARD_W,
  CHANNEL_PAD,
  COL_W,
  CORNER,
  type Column,
  cameraMove,
  cardHeader,
  cardLevel,
  chapterBand,
  crumbs,
  direct,
  FIELD_BASELINE,
  FIELD_H,
  FIT_MARGIN,
  face,
  firstCard,
  fitColumns,
  fitLines,
  fitTo,
  fromHash,
  grouped,
  gutter,
  hashOf,
  ICON_SIZE,
  inspectorLabel,
  KIND,
  type Kind,
  LABEL_W,
  LANE_FADE,
  LANE_PAD,
  LINE_SPACING,
  labelScales,
  layoutForView,
  MARK_R,
  MAX_ZOOM,
  MIN_NAME_WIDTH,
  NAME_H,
  NOTE_GAP,
  NOTE_W,
  nameHeight,
  nextMark,
  nextNote,
  noteBadges,
  outside,
  PAD,
  type Pt,
  parse,
  parseClause,
  polyline,
  proseValue,
  REF_W,
  SLICE_INSET,
  STICKY_GAP,
  STICKY_LINES,
  SUMMARY_LINE,
  SUMMARY_PAD,
  served,
  shortIds,
  sliceHeader,
  sliceRows,
  source,
  stickies,
  summaryDrawing,
  summaryHeader,
  summaryLines,
  summaryText,
  TABLE_PAD,
  TITLE_LINE,
  titled,
  usedLanes,
  type View,
  valueLines,
  wording,
  wrap,
  zoomAt,
  zoomLevel,
} from "../viewer/src/layout.ts"
import { read } from "../viewer/src/read.ts"
import { layout, measure } from "./measure.ts"

// A model read from its spec JSON alone, as a hand-written one is.
const model = read({
  name: "Todo List Application",
  model: JSON.parse(
    readFileSync(fileURLToPath(new URL("./todo-app.json", import.meta.url)), "utf8"),
  ),
})
const out = layout(model)
const byId = new Map(out.boxes.map((b) => [b.id, b]))
const rowOf = (b: { y: number; h: number }) =>
  out.rows.find((r) => b.y >= r.y && b.y + b.h <= r.y + r.h)

test("the inspector distinguishes each slice pattern from the role of its selected card", () => {
  for (const [index, pattern, kind, role] of [
    [0, "state change", "command", "command"],
    [5, "state view", "readModel", "view"],
    [8, "automation", "automation", "processor"],
    [9, "translation", "automation", "processor"],
  ] as const) {
    const type = out.columns[index]?.slice.sliceType
    assert.equal(inspectorLabel("slice", type), pattern)
    assert.equal(inspectorLabel(kind, type), role)
  }
  assert.equal(inspectorLabel("slice"), "slice")
})

test("parse reads a name, its fields, and the key columns", () => {
  assert.deepEqual(parse("TodoList(*userId, *listId, name)"), {
    name: "TodoList",
    fields: ["userId", "listId", "name"],
    keys: ["userId", "listId"],
  })
  assert.deepEqual(parse("ListCompleter"), { name: "ListCompleter", fields: [], keys: [] })
})

test("specification words read as prose while identifiers and notation stay monospaced", () => {
  assert.equal(proseValue("title", "Café au lait"), true)
  assert.equal(proseValue("sideToMove", "white"), true)
  assert.equal(proseValue("userId", "alice"), false)
  assert.equal(proseValue("count", "2"), false)
  assert.equal(proseValue("done", "false"), false)
  assert.equal(proseValue("position", "r5k1/pp3ppp/2p5/8/8/2P2N2/PP3PPP/R5K1 w - - 6 22"), false)
  assert.equal(proseValue("items", "[{name: Milk}]"), false)
})

test("parseClause gives one line per field, and a rejection its message", () => {
  assert.deepEqual(parseClause("ItemAdded(listId=list-1, tags=[a, b])"), {
    name: "ItemAdded",
    lines: ["listId = list-1", "tags = [a, b]"],
    error: false,
  })
  assert.deepEqual(parseClause("Ordered(items=[{name: a, qty: 2}], to={city: b, zip: c})").lines, [
    "items = [{name: a, qty: 2}]",
    "to = {city: b, zip: c}",
  ])
  assert.deepEqual(valueLines("[{name: a, qty: 2}, {name: b, qty: 1}]"), [
    "[{name: a, qty: 2},",
    " {name: b, qty: 1}]",
  ])
  assert.deepEqual(valueLines("[a, b]"), ["[a, b]"])
  assert.deepEqual(valueLines("{city: b, zip: c}"), ["{city: b, zip: c}"])
  assert.deepEqual(parseClause("Error: maximum 3 items per list"), {
    name: "Rejected",
    lines: ["maximum 3 items per list"],
    error: true,
  })
  assert.deepEqual(parseClause("Described: The list is gone"), {
    name: "Described",
    lines: ["The list is gone"],
    error: false,
    described: true,
  })
})

test("a mapped field shows where its value came from", () => {
  const sources: Source[] = [
    { from: "text" },
    { generate: [] },
    { generate: ["pageId", "Pages"] },
    { value: 0 },
  ]
  assert.deepEqual(sources.map(source), [
    "← text",
    "generated",
    "generated from pageId, Pages",
    "= 0",
  ])
})

test("one column per slice, in chapter order, inside its chapter", () => {
  const slices = model.chapters.flatMap((c) => c.slices)
  assert.equal(out.columns.length, slices.length)
  for (const col of out.columns) {
    const chapter = out.chapters[col.chapter]
    assert.ok(chapter && col.x >= chapter.x && col.x + col.w <= chapter.x + chapter.w)
  }
  const xs = out.columns.map((c) => c.x)
  assert.deepEqual(
    xs,
    [...xs].sort((a, b) => a - b),
  )
  assert.deepEqual(out.columns.map((c) => c.label).slice(0, 6), [
    "CreateList",
    "AddItem",
    "CompleteItem",
    "DeleteItem",
    "DeleteList",
    "TodoList",
  ])
})

test("every card sits inside its column and inside one row", () => {
  for (const b of out.boxes) {
    const col = out.columns[b.column]
    assert.ok(col && b.x >= col.x && b.x + b.w <= col.x + col.w, `${b.name} is in its column`)
    assert.ok(rowOf(b), `${b.name} is inside a row`)
  }
})

test("no two cards overlap", () => {
  for (const a of out.boxes) {
    for (const b of out.boxes) {
      if (a === b) continue
      const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y
      assert.ok(apart, `${a.name} and ${b.name} overlap`)
    }
  }
})

test("cards land in the lanes the canvas gives them", () => {
  for (const b of out.boxes) {
    const row = rowOf(b)
    const slice = out.columns[b.column]?.slice
    assert.ok(row && slice)
    if (b.kind === "ui" || b.kind === "external") assert.equal(row.id, `actor:${slice.actor}`)
    if (b.kind === "automation")
      assert.equal(row.id, slice.external_event ? "actor:system" : `actor:${slice.actor}`)
    if (b.kind === "event") assert.equal(row.id, `stream:${slice.aggregate}`)
    if (b.kind === "command" || b.kind === "readModel") assert.equal(row.id, "middle")
  }
  const ids = out.rows.map((r) => r.id)
  assert.ok(
    ids.indexOf("actor:user") < ids.indexOf("actor:system") &&
      ids.indexOf("actor:system") < ids.indexOf("actor:calendar"),
    "actor lanes follow the model's actor order",
  )
})

test("every edge joins two cards, and a projection is fed by each of its events", () => {
  for (const e of out.edges) assert.ok(byId.has(e.from) && byId.has(e.to))
  const projection = out.columns.find((c) => Array.isArray(c.slice.trigger))
  assert.ok(projection)
  const target = out.boxes.find((b) => b.column === projection.index && b.kind === "readModel")
  assert.ok(target)
  const feeding = out.edges.filter((e) => e.to === target.id)
  const sources = feeding.map((e) => byId.get(e.from)).filter((b): b is Box => b !== undefined)
  assert.deepEqual(
    sources.map((b) => b.name).sort(),
    (projection.slice.trigger as string[]).map((t) => parse(t).name).sort(),
  )
  for (const s of sources) assert.equal(s.kind, "event")
  for (const e of feeding) {
    assert.ok(e.points.length >= 2, "a crossing edge is routed corner by corner")
    for (const [x, y] of e.points) assert.ok(x >= 0 && x <= out.width && y >= 0 && y <= out.height)
  }
})

test("List Completer reacts to Item Completed and only Complete List queries Todo List", () => {
  const column = out.columns.find((c) => c.slice.automation)
  assert.ok(column)
  const gear = out.boxes.find((b) => b.column === column.index && b.kind === "automation")
  const command = out.boxes.find((b) => b.column === column.index && b.kind === "command")
  assert.ok(gear && command)
  assert.equal(rowOf(gear)?.id, "actor:system")
  assert.equal(
    out.boxes.filter((b) => b.column === column.index && b.compact).length,
    0,
    "no reference card when the view is drawn in full",
  )
  const search = out.boxes.find(
    (b) => b.name === "TodoList" && b.kind === "readModel" && !b.compact,
  )
  assert.ok(search)
  assert.ok(!out.edges.some((e) => e.from === search.id && e.to === gear.id))
  const reads = out.edges.find((e) => e.from === search.id && e.to === command.id)
  assert.ok(reads?.dashed, "a dashed edge from the view to the command")
  assert.equal(reads.relation, "query")
  const start = reads.points[0]
  assert.equal(start?.[1], search.y + search.h, "leaves below the intervening views")
  const end = reads.points.at(-1)
  assert.ok(
    end && end[1] === command.y + command.h && end[0] > command.x && end[0] < command.x + command.w,
  )
  const trigger = out.edges.find(
    (e) => e.to === gear.id && byId.get(e.from)?.name === "ItemCompleted",
  )
  assert.ok(trigger)
  assert.equal(trigger.relation, "trigger")
  const into = trigger.points.at(-1)
  assert.deepEqual(into, [gear.x, gear.y + gear.h / 2], "a single input is centered")
  const rise = trigger.points.at(-3)
  const source = byId.get(trigger.from)
  const lane = source && rowOf(source)
  assert.ok(lane && lane.label === "Items")
  assert.ok(rise && rise[0] > column.x && rise[0] < gear.x, "rises inside List Completer")
  assert.equal(trigger.points.length, 5, "one turn out, one up and one into the processor")
  const drop = rise[1] - (source.y + source.h)
  const queryTurn = reads.points[1]
  assert.ok(queryTurn)
  const interaction = rowOf(search)
  assert.ok(interaction)
  assert.equal(interaction.y + interaction.h - queryTurn[1], LINE_SPACING)
  assert.ok(drop >= 2 * CORNER, "the first bend has room for its full radius")
  assert.ok(lane.y + lane.h - rise[1] >= LINE_SPACING, "clear of the next lane")
  for (const index of [source.column, column.index]) {
    const frame = bounds(out, { column: index })
    assert.ok(frame && frame.y + frame.h >= rise[1], "Fit includes the turn at either end")
  }
})

test("events update views from below regardless of which side the event is on", () => {
  for (const e of out.edges.filter((e) => e.relation === "project")) {
    const view = byId.get(e.to)
    assert.ok(view)
    assert.equal(e.points.at(-1)?.[1], view.y + view.h, view.name)
  }
})

test("the earliest event gets the deepest available tracks below intervening cards", () => {
  const items = out.rows.find((row) => row.id === "stream:items")
  assert.ok(items)
  const routes = out.edges.flatMap((edge) => {
    const source = byId.get(edge.from)
    const target = byId.get(edge.to)
    if (!edge.track || !source || !target || rowOf(source) !== items) return []
    const bend = edge.points[1]
    assert.ok(bend)
    return [{ source: source.name, target: target.name, y: bend[1] }]
  })
  // The six runs below Item Deleted overlap between it and the first view.
  routes.sort((a, b) => b.y - a.y)
  assert.deepEqual(
    routes.map(({ source, target }) => [source, target]),
    [
      ["ItemAdded", "ItemSearch"],
      ["ItemAdded", "ListItems"],
      ["ItemAdded", "TodoList"],
      ["ItemCompleted", "ListCompleter"],
      ["ItemCompleted", "ItemSearch"],
      ["ItemCompleted", "ListItems"],
    ],
  )
  for (const [i, route] of routes.entries())
    assert.equal(route.y, items.y + items.h - (i + 1) * LINE_SPACING)
})

test("clear event exits share a side, nearest destination first at every zoom", () => {
  for (const scale of [1, 0.81, 0.586, 0.403, MIN_NAME_WIDTH / CARD_W]) {
    const drawing = scale === 1 ? out : summaryDrawing(out, scale, measure)
    const event = drawing.boxes.find((b) => b.name === "ItemDeleted")
    assert.ok(event)
    const routes = drawing.edges.filter((e) => e.from === event.id)
    assert.equal(routes.length, 2)
    for (const [i, target] of ["ListItems", "ItemSearch"].entries()) {
      const edge = routes.find((e) => byId.get(e.to)?.name === target)
      assert.ok(edge)
      const [exit, bend, tip] = edge.points
      assert.ok(exit && bend && tip)
      assert.equal(edge.points.length, 3)
      assert.equal(exit[0], event.x + event.w)
      assert.ok(Math.abs(exit[1] - (event.y + event.h / 2 + (i - 0.5) * LINE_SPACING)) < 1e-8)
      assert.equal(bend[1], exit[1])
      assert.equal(bend[0], tip[0])
      assert.ok(bend[0] > exit[0] && tip[1] < bend[1])
    }
  }
})

test("an event note reserves the side even when its paper shrinks to a badge", () => {
  const noted = layout({
    ...model,
    notes: { ...model.notes, ItemDeleted: [{ kind: "info", text: "Why?" }] },
  })
  const event = noted.boxes.find((b) => b.name === "ItemDeleted")
  assert.ok(event)
  const paths = noted.edges.filter((e) => e.from === event.id)
  assert.equal(paths.length, 2)
  for (const edge of paths) {
    assert.equal(edge.points[0]?.[1], event.y + event.h)
    assert.ok(edge.track)
  }
})

test("a fieldless event grows just enough for two clear exits", () => {
  const board = structuredClone(model)
  for (const slice of board.chapters.flatMap((c) => c.slices)) {
    if (slice.name === "DeleteItem") slice.events = ["ItemDeleted()"]
  }
  const drawn = layout(board)
  const event = drawn.boxes.find((b) => b.name === "ItemDeleted")
  assert.ok(event && !event.fields.length)
  assert.equal(event.h, 2 * CHANNEL_PAD + LINE_SPACING)
  assert.equal(drawn.edges.filter((e) => e.from === event.id && !e.track).length, 2)
})

test("three neighboring views share an event side and keep their order in phone Fit", () => {
  const source = model.chapters[0]?.slices[1]
  const view = model.chapters[1]?.slices[1]
  assert.ok(source && view)
  const views = ["First", "Second", "Third"].map((name) => ({
    ...view,
    name,
    read_models: [`${name}(id)`],
    trigger: ["ItemAdded"],
  }))
  const board = layout({ ...model, chapters: [{ name: "Updates", slices: [source, ...views] }] })
  const size = { w: 285, h: 844 }
  const fit = fitTo(board, null, size, measure)
  assert.ok(fit)
  const fitted = layoutForView(board, fit, size.w)
  const event = fitted.boxes.find((b) => b.name === "ItemAdded")
  assert.ok(event)
  const exits = fitted.edges.filter((e) => e.from === event.id)
  assert.equal(exits.length, 3)
  for (const [i, e] of exits.entries()) {
    const start = e.points[0]
    assert.ok(start)
    assert.equal(start[0], event.x + event.w)
    assert.ok(Math.abs(start[1] - event.y - event.h / 2 - (i - 1) * fitted.trackSpacing) < 1e-8)
  }
  assert.ok(event.h >= 2 * fitted.trackSpacing + 2 * CHANNEL_PAD)
  const lane = fitted.rows.find((r) => r.id === "stream:items")
  assert.ok(lane && event.y >= lane.y && event.y + event.h <= lane.y + lane.h)
})

test("opposite approaches rise separately and only the obstructed update drops", () => {
  const route = (name: string) => {
    const edge = out.edges.find((e) => byId.get(e.from)?.name === name && e.relation === "project")
    assert.ok(edge)
    return edge
  }
  const left = route("ListDeleted")
  const right = route("ListCompleted")
  const card = byId.get(right.from)
  assert.ok(card)
  assert.deepEqual(right.points[0], [card.x, card.y + card.h / 2])
  assert.equal(left.points.length, 3)
  assert.equal(right.points.length, 3)
  const created = route("ListCreated")
  assert.equal(created.track, 1)
  const turns = [left, created, right].map((e) => e.points.at(-2)?.[0] ?? 0)
  assert.ok(turns[0] !== undefined && turns[1] !== undefined && turns[2] !== undefined)
  assert.ok(turns[1] - turns[0] >= LINE_SPACING && turns[2] - turns[1] >= LINE_SPACING)
})

test("summary turns reclaim space from hidden fields while clearing the visible cards", () => {
  const drawing = summaryDrawing(out, 0.43, measure)
  const source = drawing.boxes.find((b) => b.name === "ListCreated")
  const obstacle = drawing.boxes.find((b) => b.name === "ListDeleted")
  assert.ok(source && obstacle)
  const edge = drawing.edges.find((e) => e.from === source.id)
  const turn = edge?.points[1]
  assert.ok(turn)
  const gap = turn[1] - Math.max(source.y + source.h, obstacle.y + obstacle.h)
  assert.ok(gap >= 2 * CORNER && gap <= LANE_PAD + CHANNEL_PAD)
})

test("a view nothing draws in full still gets a reference card", () => {
  const copy: Board = JSON.parse(JSON.stringify(model))
  for (const c of copy.chapters)
    c.slices = c.slices.filter((s) => !s.read_models?.some((r) => r.startsWith("TodoList")))
  const ref = layout(copy).boxes.find((b) => b.name === "TodoList")
  assert.ok(ref?.compact && ref.canonical === undefined)
})

test("lanes say what they are: the system lane is the automations, and an External System's is External", () => {
  const labels = out.rows.filter((r) => r.sub).map((r) => `${r.label} (${r.sub})`)
  assert.deepEqual(labels, [
    "User (Actor)",
    "Automations (System)",
    // From the JSON alone, lanes come in the order the slices first name them.
    "Lists (Stream)",
    "Items (Stream)",
    "Calendar (External)",
  ])
})

test("an unobstructed view-to-screen connection stays straight", () => {
  const displays = out.edges.filter((e) => e.relation === "display")
  assert.ok(displays.length)
  for (const { points } of displays) {
    assert.equal(points.length, 2)
    assert.equal(points[0]?.[0], points[1]?.[0])
  }
})

test("a screen is a wireframe of its command or its view", () => {
  const create = out.boxes.find((b) => b.kind === "ui" && b.name === "CreateList")
  assert.deepEqual(create?.form, ["userId", "name"])
  assert.equal(create?.button, "CreateList")
  assert.equal(create?.tables, undefined)
  const list = out.boxes.find((b) => b.kind === "ui" && b.name === "ListTodoLists")
  assert.deepEqual(list?.form, [])
  const [table] = list?.tables ?? []
  assert.deepEqual(
    [table?.name, table?.inputs, table?.fields],
    ["TodoList", ["userId"], ["userId", "listId", "name", "itemCount", "status"]],
  )
  assert.equal(list?.button, undefined)
  assert.ok(table && table.columns.length < 5 && table.more)
})

test("a view's context is asked under its name on every screen that shows it", () => {
  const screens = out.boxes.filter((b) => b.kind === "ui" && b.name === "ListScreen")
  assert.ok(screens.length > 1)
  for (const screen of screens)
    assert.deepEqual(
      screen.tables?.map((t) => [t.name, t.inputs]),
      [["ListItems", ["listId"]]],
    )
})

test("a screen's table shows one row for a view with no key column, and two for any other", () => {
  const revenue = layout({
    ...model,
    chapters: [
      {
        name: "Sales",
        slices: [
          {
            name: "Revenue",
            actor: "user",
            aggregate: "lists",
            ui: "Revenue",
            read_models: ["Revenue(total)"],
            trigger: ["ItemAdded(listId)"],
            tests: [],
          },
        ],
      },
    ],
  })
  const ui = (board: ReturnType<typeof layout>, name: string) =>
    board.boxes.find((b) => b.kind === "ui" && b.name === name)
  assert.equal(ui(revenue, "Revenue")?.tables?.[0]?.rows, 1)
  assert.equal(ui(out, "ListTodoLists")?.tables?.[0]?.rows, undefined)
})

test("a table shows the columns that fit and counts the rest", () => {
  const { columns, more } = fitColumns(
    ["userId", "listId", "name", "itemCount", "status"],
    144,
    measure,
  )
  assert.ok(columns.length >= 2 && columns.length < 5)
  assert.equal(more, 5 - columns.length)
  const last = columns.at(-1)
  const countWidth = measure(`+${more}`, "table") + TABLE_PAD / 2
  assert.ok(last && last.x + last.w <= 144 - countWidth, "room is left for the +n")
  const fit = fitColumns(["A", "B", "C", "D"], 50, measure)
  assert.equal(fit.columns.length, 2, "only reserve the space the count actually needs")
  assert.deepEqual(fitColumns(["a"], 144, measure), {
    columns: [{ name: "a", x: 0, w: measure("a", "table") + TABLE_PAD }],
    more: 0,
  })
})

test("a side with only incoming arrows centers the group and preserves the order of turns", () => {
  const items = out.boxes.find((b) => b.kind === "readModel" && b.name === "ListItems")
  assert.ok(items)
  const routes = out.edges.filter((e) => e.to === items.id).map((e) => e.points)
  assert.equal(routes.length, 3)
  // From the left, the line nearest the card must turn first.
  routes.sort((a, b) => (a.at(-2)?.[1] ?? 0) - (b.at(-2)?.[1] ?? 0))
  const center = items.x + items.w / 2
  const ends = routes.map((points) => points.at(-1)?.[0])
  assert.equal(LINE_SPACING, 20)
  assert.deepEqual(ends, [center - LINE_SPACING, center, center + LINE_SPACING])
  // Tracks between these turns may carry updates to other views.
  let previous = -Infinity
  for (const points of routes) {
    const turn = points.at(-2)
    assert.ok(turn && turn[1] - previous >= LINE_SPACING)
    previous = turn[1]
    assert.equal(points.at(-1)?.[1], items.y + items.h)
    assert.equal(points.at(-1)?.[0], points.at(-2)?.[0])
  }
})

test("a crowded view keeps every arrow on its bottom edge, tightening only when needed", () => {
  const source = model.chapters[0]?.slices[1]
  const view = model.chapters[1]?.slices[1]
  assert.ok(source && view)
  for (const count of [8, 10]) {
    const trigger = Array.from({ length: count }, (_, i) => `ItemAdded${i}(listId)`)
    const slices = [
      ...trigger.map((event, i) => ({ ...source, name: `Add${i}`, events: [event] })),
      { ...view, trigger },
    ]
    const drawn = layout({ ...model, chapters: [{ name: "Test", slices }] })
    const target = drawn.boxes.find((b) => b.kind === "readModel")
    assert.ok(target)
    const tips = drawn.edges
      .filter((e) => e.to === target.id)
      .map((e) => {
        const tip = e.points.at(-1)
        assert.ok(tip && tip[1] === target.y + target.h)
        assert.ok(tip[0] > target.x && tip[0] < target.x + target.w)
        return tip[0]
      })
      .sort((a, b) => a - b)
    assert.equal(tips.length, count)
    const step = count === 8 ? 20 : 16
    for (const [i, x] of tips.entries()) {
      assert.equal(x, target.x + target.w / 2 + (i - (count - 1) / 2) * step)
    }
  }
})

test("outgoing arrows clear the straight incoming arrow on an event", () => {
  const created = out.boxes.find((b) => b.kind === "event" && b.name === "ListCreated")
  assert.ok(created)
  for (const e of out.edges.filter((e) => e.from === created.id)) {
    const [x, y] = e.points[0] ?? ([0, 0] as const)
    assert.ok(
      x > created.x + created.w / 2 || y > created.y + created.h / 2,
      "leaves right of or below centre",
    )
  }
})

test("updates stay centred until queries need the space, then share the whole edge", () => {
  for (const [queries, first, step, width] of [
    [1, 54, 20, 168],
    [2, 54, 20, 168],
    [4, 16, 20, 168],
    [8, 12, 144 / 11, 168],
    [16, 12, 12, 252],
  ] as const) {
    const readers = Array.from({ length: queries - 1 }, (_, i) => ({
      name: `Reader${i}`,
      command: `ReadList${i}(listId)`,
      reads: [{ name: "TodoList", processor: false, command: true }],
      actor: "user",
      aggregate: "lists",
      tests: [],
    }))
    const drawn = layout({
      ...model,
      chapters: [...model.chapters, { name: "Readers", slices: readers }],
    })
    const view = drawn.boxes.find(
      (b) => b.kind === "readModel" && b.name === "TodoList" && !b.compact,
    )
    assert.ok(view)
    assert.equal(view.w, width)
    const column = drawn.columns[view.column]
    assert.ok(column)
    assert.equal(view.x + width / 2, column.x + column.cardsW / 2)
    const tips = (input: boolean) =>
      drawn.edges
        .filter((e) =>
          input
            ? e.relation === "project" && e.to === view.id
            : e.relation === "query" && e.from === view.id,
        )
        .map((e) => {
          const tip = e.points.at(input ? -1 : 0)
          assert.ok(tip && tip[1] === view.y + view.h)
          return tip[0] - view.x
        })
        .sort((a, b) => a - b)
    const updates = tips(true)
    const reads = tips(false)
    assert.equal(updates.length, 4)
    assert.equal(reads.length, queries)
    for (const [i, x] of [...updates, ...reads].entries())
      assert.ok(Math.abs(x - (first + i * step)) < 0.001, `${queries} queries, arrow ${i}`)
  }
})

test("a direct route leaves the side facing its target and enters the side facing its source", () => {
  const a: Box = {
    id: "a",
    kind: "command",
    name: "",
    title: [""],
    fields: [],
    keys: [],
    column: 0,
    x: 0,
    y: 0,
    w: 100,
    h: 40,
  }
  const b: Box = { ...a, id: "b", y: 100 }
  assert.deepEqual(direct(a, b), [
    [50, 40],
    [50, 100],
  ])
  assert.deepEqual(direct(b, { ...a, x: 300 }), [
    [100, 120],
    [200, 120],
    [200, 20],
    [300, 20],
  ])
  assert.equal(
    polyline([
      [0, 0],
      [0, 100],
      [50, 100],
    ]),
    "M0 0 L0 88 Q0 100 12 100 L50 100",
  )
})

test("a processor keeps an adjacent query and a trigger separate up to its side", () => {
  const next = layout({
    name: "x",
    description: "",
    actors: [
      { id: "user", name: "User", type: "user" },
      { id: "system", name: "System", type: "system" },
    ],
    aggregates: [{ id: "notes", name: "Notes" }],
    chapters: [
      {
        name: "Ch",
        slices: [
          {
            name: "Capture",
            actor: "user",
            aggregate: "notes",
            ui: "Notes/Capture",
            command: "Capture(noteId)",
            events: ["Captured(noteId, destination)"],
            tests: [],
          },
          {
            name: "ToSync",
            actor: "user",
            aggregate: "notes",
            read_models: ["ToSync(*noteId, destination)"],
            trigger: ["Captured(noteId)"],
            tests: [],
          },
          {
            name: "Sync",
            actor: "system",
            aggregate: "notes",
            automation: "Syncer",
            trigger: ["Captured(noteId)"],
            reads: [{ name: "ToSync", processor: true, command: false }],
            command: "SyncNote(noteId)",
            events: ["Synced(noteId)"],
            tests: [],
          },
        ],
      },
    ],
    notes: {},
  })
  const view = next.boxes.find((b) => b.kind === "readModel")
  const gear = next.boxes.find((b) => b.kind === "automation")
  assert.ok(view && gear && gear.column === view.column + 1)
  const reads = next.edges.find((e) => e.from === view.id && e.to === gear.id)
  assert.ok(reads)
  const lane = next.rows.find((r) => r.id === "middle")
  assert.ok(lane)
  assert.equal(reads.points[0]?.[1], view.y + view.h)
  assert.equal(reads.points[1]?.[1], lane.y + lane.h - LINE_SPACING)
  assert.equal(reads.points.at(-1)?.[0], gear.x, "enters the automation's left side")
  const trigger = next.edges.find((e) => e.to === gear.id && e.relation === "trigger")
  assert.ok(trigger)
  assert.equal(trigger.points.at(-1)?.[0], gear.x)
  // The short side can tighten the tips, but the two rises keep full spacing.
  assert.notDeepEqual(trigger.points.at(-1), reads.points.at(-1))
  assert.ok(
    !blocked(trigger.points.slice(0, -1), [], [], [reads.points.slice(0, -1)], LINE_SPACING),
  )
})

test("each update turns up inside the receiving slice and its source stream", () => {
  for (const edge of out.edges.filter((e) => e.relation === "project")) {
    const event = byId.get(edge.from)
    const view = byId.get(edge.to)
    const turn = edge.points.at(-2)
    assert.ok(event && view && turn)
    const row = rowOf(event)
    assert.ok(row && row.kind === "stream")
    assert.ok(
      turn[1] >= row.y + LINE_SPACING && turn[1] <= row.y + row.h - LINE_SPACING,
      event.name,
    )
    assert.ok(turn[0] >= view.x && turn[0] <= view.x + view.w, view.name)
    const frame = bounds(out, { column: view.column })
    assert.ok(frame && frame.y + frame.h >= row.y + row.h)
    assert.equal(frame.w, out.columns[view.column]?.w)
  }
})

test("a view keeps every contributing stream visible without lighting unrelated streams", () => {
  for (const [name, streams] of [
    ["ItemSearch", ["stream:items"]],
    ["ListItems", ["stream:items"]],
    ["TodoList", ["stream:items", "stream:lists"]],
  ] as const) {
    const column = out.columns.findIndex((c) => c.label === name)
    const used = usedLanes(out, { column })
    assert.deepEqual([...used].filter((id) => id.startsWith("stream:")).sort(), streams)
  }
})

test("every line a card draws stands inside it, top to bottom, compact and full, for every kind", () => {
  const TEXT_DROP = 4
  for (const kind of Object.keys(KIND) as Kind[]) {
    for (const compact of [false, true]) {
      for (const title of [["One"], ["Two", "Lines"]]) {
        const box = {
          kind,
          w: CARD_W,
          title,
          fields: ["id", "name"],
          compact,
          form: ["name"],
          button: "Add",
          tables: [
            { name: "A", inputs: ["id"], fields: ["id", "name"], columns: [], more: 0 },
            { name: "B", inputs: [], fields: ["id"], columns: [], more: 0 },
          ],
        }
        const at = face(box)
        const header = cardHeader({ title, w: CARD_W, h: at.h }, 1)
        const titleEnd = header.y + (title.length - 0.5) * TITLE_LINE
        const tops = [
          titleEnd,
          ...at.inputs.map((i) => i.y + 17),
          ...(at.button === undefined ? [] : [at.button + 20]),
          ...at.tables.flatMap((t) => [t.top + 9, ...t.inputs.map((i) => i.y + 17), t.table + 44]),
          ...at.fields.map((f) => f.y + TEXT_DROP),
        ]
        const where = `${kind}${compact ? " compact" : ""}, ${title.length} title lines`
        assert.deepEqual(
          tops,
          [...tops].sort((a, b) => a - b),
          `${where}: lines in order`,
        )
        assert.ok(Math.max(...tops) <= at.h, `${where}: ${Math.max(...tops)} > ${at.h}`)
        assert.equal(
          at.fields.length + at.inputs.length,
          compact ? 0 : kind === "ui" ? 1 : 2,
          where,
        )
      }
    }
  }
})

test("a repeated command opens its fields even when an automation shares its name", () => {
  const ref = out.boxes.find((b) => b.kind === "command" && b.name === "AddItem" && b.compact)
  assert.ok(ref)
  assert.equal(firstCard(out, ref)?.id, ref.canonical)
})

test("commands and views in separate columns share the interaction row", () => {
  const tops = out.boxes
    .filter((b) => b.kind === "command" || b.kind === "readModel")
    .map((b) => b.y)
  assert.equal(new Set(tops).size, 1)
})

test("a later appearance of an element is collapsed and points at the first", () => {
  const [full, ...later] = out.boxes.filter((b) => b.name === "ItemAdded" && b.kind === "event")
  assert.equal(later.length, 1)
  assert.ok(full && !full.compact && full.canonical === undefined)
  for (const b of later) {
    assert.ok(b.compact)
    assert.equal(b.canonical, full.id)
  }
})

test("compact notes follow the visible card, independent of paper height and slice notes", () => {
  const copy: Board = JSON.parse(JSON.stringify(model))
  const slice = copy.chapters[0]?.slices[0]
  assert.ok(slice)
  slice.notes = [{ kind: "info", text: "Slice" }]
  copy.notes.CreateList = [{ kind: "question", text: "Command" }]
  copy.notes.ListCreated = [
    { kind: "info", text: "Short" },
    { kind: "question", text: "Does a longer note change the position of any of the badges?" },
    { kind: "critical", text: "Urgent" },
  ]
  const drawn = layout(copy)
  for (const scale of [0.59, 0.57, 0.35, 0.3, 0.1]) {
    const { boxes } =
      cardLevel({ k: scale }) === "names" ? summaryDrawing(drawn, scale, measure) : drawn
    const event = boxes.find((b) => b.name === "ListCreated" && b.notes)
    const command = boxes.find((b) => b.kind === "command" && b.name === "CreateList")
    assert.ok(event && command)
    const badges = noteBadges(drawn, boxes, scale, measure)
    assert.equal(badges.find((n) => n.text === "Command")?.y, command.y + command.h / 2)
    assert.ok(badges.some((n) => n.text === "Slice" && n.y < command.y))
    const group = badges.filter((n) => n.subject === "List Created")
    assert.equal(group.length, scale >= 0.35 ? 3 : 1)
    for (const [i, badge] of group.entries()) {
      assert.equal(hashOf(badge.to), "#c0/event/ListCreated")
      assert.equal(badge.y, event.y + event.h / 2)
      const prev = group[i - 1]
      if (prev) assert.ok((badge.x - prev.x) * scale >= 2 * MARK_R + SUMMARY_PAD - 1e-8)
    }
    if (group.length === 1) {
      assert.equal(group[0]?.kind, "critical")
      assert.equal(group[0]?.count, scale === 0.3 ? 3 : undefined)
      assert.equal(group[0]?.text, copy.notes.ListCreated.map((n) => n.text).join("\n"))
    }
  }
})

test("slice names use the space between the outline and visible header badges", () => {
  const copy: Board = structuredClone(model)
  const slice = copy.chapters[0]?.slices[0]
  assert.ok(slice)
  slice.notes = [
    { kind: "info", text: "First note" },
    { kind: "question", text: "Second note" },
  ]
  const drawn = layout(copy)
  const col = drawn.columns[0]
  assert.ok(col)
  col.mark = "warning"
  for (const scale of [0.1, 0.155, 0.19, 0.24, 0.3, 0.47, 0.59]) {
    const header = sliceHeader(col, scale, 8)
    const center: number = (col.x + col.w / 2) * scale
    const badges = noteBadges(drawn, drawn.boxes, scale, measure).filter(
      (n) => n.y < drawn.nameY + NAME_H,
    )
    assert.ok(badges.length)
    const first = badges[0]
    const last = badges.at(-1)
    assert.ok(first && last)
    const right = first.x * scale - MARK_R - SUMMARY_PAD
    const lastRight =
      last.x * scale +
      MARK_R +
      (last.count ? SUMMARY_PAD + measure(String(last.count), "summary") : 0)
    assert.ok(lastRight + SUMMARY_PAD <= center + header.markX - MARK_R + 1e-8)
    if (zoomLevel(scale) !== "overview") {
      const left = center - header.width / 2 + Math.max(SUMMARY_PAD, PAD * scale)
      assert.ok(Math.abs(center + header.textX - (left + right) / 2) < 1e-8)
      assert.ok(Math.abs(header.room - (right - left)) < 1e-8)
    }
  }
})

test("an element's notes stand in a rail beside its slice, level with its first card, which keeps its height", () => {
  const copy: Board = JSON.parse(JSON.stringify(model))
  copy.notes.ItemAdded = [
    { text: "Titles are trimmed.", kind: "info" },
    {
      text: "What if two devices add the same item at once, both offline, and sync it later on?",
      kind: "question",
    },
  ]
  copy.notes.CreateList = [{ text: "Rate limited.", kind: "critical" }]
  const drawn = layout(copy)
  const [full, ...later] = drawn.boxes.filter((b) => b.name === "ItemAdded")
  const plain = out.boxes.find((b) => b.id === full?.id)
  assert.ok(full && plain)
  assert.equal(full.h, plain.h, "notes take width, not height")
  const col = drawn.columns[full.column]
  const [info, question] = col?.notes ?? []
  assert.ok(col && info && question)
  for (const scale of [0.1, 0.5, 0.8, 1]) {
    const header = sliceHeader(col, scale, 8)
    const centre: number = (col.x + col.w / 2) * scale + header.textX
    const anchor: { x: number; w: number } = zoomLevel(scale) === "overview" ? full : col
    assert.ok(Math.abs(centre - (anchor.x + anchor.w / 2) * scale) < 1e-9)
    if (zoomLevel(scale) !== "overview") {
      assert.equal(header.room, header.width - 2 * Math.max(SUMMARY_PAD, PAD * scale))
    }
    assert.equal(header.width, (col.w - 2 * SLICE_INSET) * scale)
    assert.equal(header.radius, 8 * scale, "the header follows the outline at every zoom")
  }
  assert.deepEqual([info.kind, question.kind], ["info", "question"])
  assert.equal(info.subject, "Item Added", "its tooltip names what it is about")
  assert.equal(
    info.lines.join(" "),
    "Titles are trimmed.",
    "its text alone: its kind is its badge's",
  )
  assert.equal(info.y, full.y, "level with the card it is about")
  assert.equal(question.y, info.y + info.h + STICKY_GAP)
  assert.equal(info.x, full.x + full.w + NOTE_GAP, "a note stands NOTE_GAP right of the card")
  assert.equal(
    col.x + col.w - (info.x + NOTE_W),
    full.x - col.x,
    "the column ends as far after the note as it begins before the card",
  )
  assert.equal(col.w, (out.columns[full.column]?.w ?? 0) + NOTE_W + NOTE_GAP)
  assert.equal(question.lines.length, STICKY_LINES)
  assert.ok(question.lines.at(-1)?.endsWith("…"), "a long note is cut; the detail has it whole")
  for (const b of later) assert.equal(b.notes, undefined)
  const [ui, command] = drawn.boxes.filter((b) => b.name === "CreateList")
  assert.deepEqual([ui?.kind, ui?.notes], ["ui", undefined], "a screen named by its method")
  assert.equal(command?.notes?.[0]?.kind, "critical")
})

test("a card title shares one row with its icon, issue badge and optional link", () => {
  const name = "IllegalMoveForfeiter"
  for (const linked of [false, true]) {
    for (const marked of [false, true]) {
      const lines = titled({ name }, CARD_W, linked, measure, marked)
      const room = CARD_W - 2 * PAD - 22 - (linked ? 26 : 0) - (marked ? 18 : 0)
      assert.equal(lines.join("").replaceAll(" ", ""), name)
      for (const line of lines) assert.ok(measure(line, "title") <= room, line)
    }
  }
  const card = face({ kind: "command", title: ["Add Item"], fields: [], compact: true })
  assert.equal(card.h, 2 * PAD + ICON_SIZE)
})

test("the first title line anchors the icon even when the name wraps", () => {
  const title = ["Delete", "List"]
  const box = { title, w: CARD_W, h: 2 * PAD + ICON_SIZE + TITLE_LINE }
  assert.equal(cardHeader(box, 1).y, PAD + ICON_SIZE / 2)
  const header = cardHeader(box, labelScales(0.7).card)
  assert.equal(header.icon, ICON_SIZE)
  assert.equal(header.y, PAD + ICON_SIZE / 2)
})

test("single-line processors share a height and baseline at detail and summary zoom", () => {
  for (const drawing of [out, summaryDrawing(out, 0.8, measure)]) {
    const processors = drawing.boxes.filter((box) => box.kind === "automation")
    assert.deepEqual(
      processors.map((box) => box.name),
      ["ListCompleter", "AddItem"],
    )
    const [long, short] = processors
    assert.ok(long && short)
    assert.equal(long.h, 2 * PAD + 16)
    assert.deepEqual([long.y, long.h], [short.y, short.h])
  }
})

test("a name wraps before truncation on short and tall cards across summary zoom", () => {
  const processor = out.boxes.find((box) => box.name === "ListCompleter")
  const command = out.boxes.find((box) => box.name === "CompleteList")
  const event = out.boxes.find((box) => box.name === "ItemAdded" && box.compact)
  assert.ok(processor && command && event)
  const cards: Box[] = [processor, command, event]
  for (const scale of [0.35, 0.375, 0.4, 0.41, 0.42, 0.43]) {
    const drawing = summaryDrawing(out, scale, measure)
    for (const original of cards) {
      const card = drawing.boxes.find((b) => b.id === original.id)
      assert.ok(card)
      const header = summaryHeader(card.w, scale)
      const { room, font } = header
      const count = summaryLines(card.h, scale, header)
      const name = summaryText(card)
      const lines = fitLines(name, room, count, (s) => measure(s, font))
      assert.equal(lines.join(" "), name, `${name} at ${scale}`)
    }
  }
})

test("even the narrowest readable summary can wrap with both insets intact", () => {
  const scale = MIN_NAME_WIDTH / CARD_W
  const { boxes } = summaryDrawing(out, scale, measure)
  for (const card of boxes) {
    const header = summaryHeader(card.w, scale)
    const lines = wrap(summaryText(card), header.room, (s) => measure(s, header.font))
    const height = Math.min(2, lines.length) * header.line + 2 * header.pad
    assert.ok(card.h * scale >= height - 1e-8, card.name)
  }
})

test("a summary line needs room for its inset before it can be shown", () => {
  const header = summaryHeader(CARD_W, 0.29)
  const twoLines = 2 * header.line
  assert.equal(summaryLines(twoLines, 1, header), 1)
  assert.equal(summaryLines(twoLines + 2 * header.pad, 1, header), 2)
})

test("only a name that wraps grows a second line at Fit", () => {
  const scale = fitTo(out, null, { w: 1208, h: 794 }, measure)?.k
  assert.ok(scale)
  const [long, short] = summaryDrawing(out, scale, measure).boxes.filter(
    (b) => b.kind === "automation",
  )
  assert.ok(long && short)
  assert.equal(long.title.length, 2)
  assert.equal(short.title.length, 1)
  assert.ok(long.h * scale >= 2 * SUMMARY_LINE)
  assert.ok(short.h * scale < 2 * SUMMARY_LINE)
})

test("equal visible line counts have equal vertical insets regardless of hidden fields", () => {
  for (const scale of [0.375, 0.4, 0.433, 0.45, 0.75]) {
    const { boxes } = summaryDrawing(out, scale, measure)
    const cards = boxes.filter((b) => ["ListCompleter", "CompleteList"].includes(b.name))
    assert.equal(cards.length, 2)
    for (const card of cards) {
      const { line, font, room, pad } = summaryHeader(card.w, scale)
      const lines = wrap(summaryText(card), room, (s) => measure(s, font))
      const inset = (card.h * scale - lines.length * line) / 2
      assert.ok(Math.abs(inset - pad) < 1e-8, `${card.name} at ${scale}: ${inset}`)
    }
  }
})

test("bottom exits keep their track spacing as fields disappear", () => {
  const original = out.edges.map((e) => e.points.map((p) => [...p]))
  for (const scale of [1, 0.81, 0.727, 0.586, 0.403, 0.342, 0.32, MIN_NAME_WIDTH / CARD_W]) {
    const drawing = scale === 1 ? out : summaryDrawing(out, scale, measure)
    const tracks = new Map<string, Set<number>>()
    for (const edge of drawing.edges) {
      if (!edge.track) continue
      const box = drawing.boxes.find((b) => b.id === edge.from)
      assert.ok(box)
      const lane = rowOf(byId.get(box.id) ?? box)
      const [start, bend, rise] = edge.points
      assert.ok(lane && start && bend && rise)
      assert.equal(start[1], box.y + box.h, box.name)
      assert.equal(start[0], bend[0])
      assert.ok(bend[1] > start[1])
      assert.equal(bend[1], rise[1])
      const gaps = tracks.get(lane.id) ?? new Set<number>()
      gaps.add(lane.y + lane.h - bend[1])
      tracks.set(lane.id, gaps)
    }
    for (const [id, gaps] of tracks) {
      const sorted = [...gaps].sort((a, b) => a - b)
      assert.deepEqual(
        sorted,
        sorted.map((_, i) => (sorted[0] ?? 0) + i * LINE_SPACING),
        id,
      )
    }
  }
  assert.deepEqual(
    out.edges.map((e) => e.points),
    original,
  )
})

test("Fit aligns summaries by row and keeps both ends of the List Completer arrow attached", () => {
  const k = 0.433
  const drawing = summaryDrawing(out, k, measure)
  const processor = drawing.boxes.find((b) => b.name === "ListCompleter")
  const command = drawing.boxes.find((b) => b.name === "CompleteList")
  assert.ok(processor && command)
  for (const box of [processor, command]) {
    const original = byId.get(box.id)
    assert.ok(original)
    assert.ok(box.h * k >= 2 * (SUMMARY_LINE + SUMMARY_PAD) - 1e-8)
    assert.equal(box.x, original.x)
    const center = box.y + box.h / 2
    for (const peer of drawing.boxes.filter((b) => byId.get(b.id)?.y === original.y))
      assert.ok(Math.abs(peer.y + peer.h / 2 - center) < 1e-8, peer.name)
  }
  const link = drawing.edges.find((e) => e.from === processor.id && e.to === command.id)
  assert.ok(link)
  assert.ok(Math.abs((link.points[0]?.[1] ?? 0) - processor.y - processor.h) < 1e-8)
  assert.equal(link.points.at(-1)?.[1], command.y)
  const trigger = drawing.edges.find((e) => e.to === processor.id)
  assert.deepEqual(trigger?.points.at(-1), [processor.x, processor.y + processor.h / 2])
  assert.ok((byId.get(processor.id)?.h ?? 0) < processor.h, "preserve the detail size")
})

test("stacked summary cards leave room for an arrowhead", () => {
  const stacked = layout({
    ...model,
    chapters: [
      {
        name: "Views",
        slices: [
          {
            name: "Lists",
            actor: "user",
            aggregate: "lists",
            read_models: ["ListCompleter", "AddItem"],
            tests: [],
          },
        ],
      },
    ],
  })
  const [top, bottom] = summaryDrawing(stacked, 0.43, measure).boxes
  assert.ok(top && bottom && bottom.y - top.y - top.h >= ARROWHEAD)
})

test("a long name wraps inside its card, which grows to hold it; a note is as tall as its text", () => {
  assert.deepEqual(titled({ name: "CompleteVendorConnection" }, CARD_W, false, measure), [
    "Complete Vendor",
    "Connection",
  ])
  const copy: Board = JSON.parse(JSON.stringify(model))
  const slice = copy.chapters[0]?.slices[0]
  assert.ok(slice?.command)
  slice.command = slice.command.replace("CreateList(", "CreateListFromEveryHousehold(")
  const long = layout(copy).boxes.find((b) => b.name === "CreateListFromEveryHousehold")
  const short = out.boxes.find((b) => b.name === "CreateList" && b.kind === "command")
  assert.ok(long && short)
  assert.deepEqual(long.title, ["Create List From", "Every Household"])
  for (const line of long.title) assert.ok(measure(line, "title") <= long.w - 24, line)
  assert.equal(long.h, short.h + TITLE_LINE)
  const note = { text: "Rate limited.", kind: "critical" } as const
  const [wide] = stickies([note], { column: 0 }, "Complete Vendor Connection", measure)
  const [narrow] = stickies([note], { column: 0 }, "Create List", measure)
  assert.deepEqual(wide?.lines, ["Rate limited."])
  assert.equal(wide?.h, narrow?.h, "the subject takes no room")
})

test("a slice's note lines up with its first card and names the slice; the lanes stay and later columns move right", () => {
  const copy: Board = JSON.parse(JSON.stringify(model))
  const slice = copy.chapters[0]?.slices[2]
  assert.ok(slice)
  slice.notes = [{ text: "Can a completed item be reopened?", kind: "question" }]
  const drawn = layout(copy)
  const [sticky] = drawn.columns[2]?.notes ?? []
  assert.ok(sticky)
  const top = Math.min(...drawn.boxes.filter((b) => b.column === 2).map((b) => b.y))
  assert.equal(sticky.y, top)
  assert.equal(sticky.subject, drawn.columns[2]?.title)
  assert.equal(drawn.rows[0]?.y, out.rows[0]?.y)
  assert.equal(drawn.columns[3]?.x, (out.columns[3]?.x ?? 0) + NOTE_W + NOTE_GAP)
  assert.equal(drawn.width, out.width + NOTE_W + NOTE_GAP)
})

test("a chapter's notes stand above its band from its left edge, in a row as tall as the tallest, and name the chapter", () => {
  assert.ok(out.chapters.every((c) => c.notes === undefined))
  const copy: Board = JSON.parse(JSON.stringify(model))
  const chapter = copy.chapters[1]
  assert.ok(chapter)
  copy.notes[chapter.name] = [
    { text: "Retries with backoff.", kind: "critical" },
    { text: "Who may see a list once it is shared with another household?", kind: "question" },
  ]
  const drawn = layout(copy)
  const band = drawn.chapters[1]
  const [critical, question] = band?.notes ?? []
  assert.ok(band && critical && question)
  assert.equal(band.x, out.chapters[1]?.x, "the slices keep their place")
  assert.deepEqual([critical.x, question.x], [band.x, band.x + NOTE_W + STICKY_GAP])
  assert.equal(critical.y, question.y)
  assert.equal(critical.subject, words(chapter.name))
  const row = Math.max(critical.h, question.h) + NOTE_GAP
  assert.equal(drawn.nameY, out.nameY + row, "the band moves down under the row")
  assert.equal(drawn.rows[0]?.y, (out.rows[0]?.y ?? 0) + row)
  assert.equal(drawn.height, out.height + row)
  for (const col of drawn.columns)
    assert.deepEqual(
      col.notes?.map((n) => n.y),
      out.columns[col.index]?.notes?.map((n) => n.y + row),
      "no rail holds the chapter's notes",
    )
})

test("specifications are off the canvas, which ends at its last lane; each is its slice's, a card per clause with a line per field", () => {
  const lanes = out.boxes.map((b) => rowOf(b) ?? { y: 0, h: 0 })
  assert.equal(out.height, Math.max(...lanes.map((r) => r.y + r.h)) + LANE_PAD)
  const column = out.columns.find((c) => c.label === "AddItem")
  assert.ok(column)
  const specs = out.specs.filter((s) => s.column === column.index)
  assert.deepEqual(
    specs.map((s) => s.title),
    column.slice.tests.map((t) => t.name),
  )
  const rejected = specs[1]
  assert.ok(rejected)
  const then = rejected.steps.find((st) => st.word === "then")
  assert.equal(then?.cards[0]?.kind, "error")
  const given = rejected.steps.find((st) => st.word === "given")
  assert.equal(given?.cards.length, 3)
  assert.equal(given?.cards[0]?.kind, "event")
  assert.equal(given?.cards[0]?.lines.length, 4)
})

test("a view's specification asks its screen in when, and shows rows in then", () => {
  const column = out.columns.find((c) => c.label === "TodoList")
  const spec = out.specs.filter((s) => s.column === column?.index).at(-1)
  const kinds = spec?.steps.map((st) => [st.word, st.cards.map((c) => c.kind)])
  assert.deepEqual(kinds, [
    ["given", ["event", "event"]],
    ["when", ["ui"]],
    ["then", ["readModel"]],
  ])
  assert.deepEqual(spec?.steps[1]?.cards[0]?.lines, ["userId = u-1"])
})

test("a view's specification whose then is empty shows no rows", () => {
  const copy: Board = JSON.parse(JSON.stringify(model))
  const slice = copy.chapters.flatMap((c) => c.slices).find((s) => s.name === "TodoList")
  const test = slice?.tests.at(-1)
  assert.ok(test)
  test.then = []
  const drawn = layout(copy)
  const column = drawn.columns.find((c) => c.label === "TodoList")
  const spec = drawn.specs.filter((s) => s.column === column?.index).at(-1)
  assert.deepEqual(spec?.steps.at(-1), {
    word: "then",
    cards: [{ kind: "description", name: "TodoList", lines: ["no rows"] }],
  })
})

test("an automation's specification with no when and an empty then shows that nothing happens", () => {
  const copy: Board = JSON.parse(JSON.stringify(model))
  const test = copy.chapters.flatMap((c) => c.slices).find((s) => s.name === "ListCompleter")
    ?.tests[0]
  assert.ok(test)
  const then = () => {
    const drawn = layout(copy)
    const column = drawn.columns.find((c) => c.label === "ListCompleter")
    const spec = drawn.specs.find((s) => s.column === column?.index)
    return spec?.steps.find((st) => st.word === "then")
  }
  test.then = []
  assert.equal(then(), undefined, "with a when, the command is issued and records nothing")
  test.when = ""
  assert.deepEqual(then(), {
    word: "then",
    cards: [{ kind: "description", name: "ListCompleter", lines: ["nothing happens"] }],
  })
})

test("focusing a chapter dims the edges that come from or go to another chapter, and only those", () => {
  const chapterOf = (id: string) => out.columns[byId.get(id)?.column ?? -1]?.chapter
  const views = out.chapters.findIndex((c) => c.name === "Views")
  const dimmed = outside(out, views)
  const crossing = out.edges.filter((e) => chapterOf(e.from) !== chapterOf(e.to))
  assert.ok(crossing.length > 0 && dimmed.size < out.edges.length)
  out.edges.forEach((e, i) => {
    const within = chapterOf(e.from) === views && chapterOf(e.to) === views
    assert.equal(dimmed.has(i), !within, `${byId.get(e.from)?.name} → ${byId.get(e.to)?.name}`)
  })
})

test("the picture shows names as words", () => {
  assert.equal(words("DrawsAndResignation"), "Draws and Resignation")
  assert.equal(words("ItemAdded"), "Item Added")
  assert.equal(words("FIDEGame"), "FIDE Game")
  assert.equal(words("ConnectOAuthCallback"), "Connect OAuth Callback")
  assert.equal(words("TodoService"), "Todo Service")
  assert.equal(out.chapters[0]?.title, "List Management")
  assert.equal(out.columns.find((c) => c.label === "ListItems")?.title, "List Items")
})

test("a translation gets an automation of ours between the external event and the command", () => {
  const column = out.columns.find((c) => c.slice.external_event)
  assert.ok(column)
  const external = out.boxes.find((b) => b.column === column.index && b.kind === "external")
  const gear = out.boxes.find((b) => b.column === column.index && b.kind === "automation")
  const command = out.boxes.find((b) => b.column === column.index && b.kind === "command")
  assert.ok(external && gear && command)
  assert.equal(rowOf(gear)?.id, "actor:system")
  const from = external.id
  const to = gear.id
  for (const drawing of [out, summaryDrawing(out, 0.43, measure)]) {
    const source = drawing.boxes.find((b) => b.id === from)
    const target = drawing.boxes.find((b) => b.id === to)
    const trigger = drawing.edges.find((e) => e.from === from && e.to === to)
    assert.ok(source && target && trigger)
    const [start, turn, rise, tip] = trigger.points
    assert.ok(start && turn && rise && tip)
    assert.deepEqual(start, [source.x, source.y + source.h / 2])
    assert.deepEqual(tip, [target.x, target.y + target.h / 2])
    assert.ok(turn[0] < source.x && turn[1] === start[1])
    assert.ok(rise[0] === turn[0] && rise[1] === tip[1])
    assert.equal(trigger.track, undefined)
    assert.ok(!blocked(trigger.points, drawing.boxes, [], []))
  }
  assert.ok(out.edges.some((e) => e.from === gear.id && e.to === command.id))
  assert.ok(!out.edges.some((e) => e.from === external.id && e.to === command.id))
})

test("a translation is run by a machine of ours, from its External System; a slice names a service only once it has one", () => {
  const column = out.columns.find((c) => c.slice.external_event)
  assert.ok(column)
  assert.deepEqual(actorOf(model, column.slice), { actor: "System", from: "Calendar" })
  const worker = { id: "list-worker", name: "ListWorker", type: "system" as const }
  const run = { ...column.slice, runner: worker.id }
  assert.deepEqual(actorOf({ ...model, actors: [...model.actors, worker] }, run), {
    actor: "List Worker",
    from: "Calendar",
  })
  const create = out.columns.find((c) => c.label === "CreateList")?.slice
  assert.ok(create)
  assert.deepEqual(actorOf(model, create), { actor: "User" })
  assert.equal(served(create), "TodoService/CreateList")
  assert.equal(served({ ...create, ui: "CreateList" }), undefined)
})

test("a call's external event is drawn in the system's lane, and a later trigger links to it", () => {
  const called = layout({
    name: "x",
    description: "",
    actors: [
      { id: "user", name: "User", type: "user" },
      { id: "remote", name: "Remote", type: "external" },
    ],
    aggregates: [{ id: "events", name: "Events" }],
    chapters: [
      {
        name: "Ch",
        slices: [
          {
            name: "Ask",
            actor: "user",
            aggregate: "events",
            ui: "Ask",
            command: "Ask(id)",
            calls: [{ actor: "remote", event: "Answered(id, detail)" }],
            tests: [],
          },
          {
            name: "Keep",
            actor: "remote",
            aggregate: "events",
            external_event: "Answered(id, detail)",
            command: "Keep(id, detail)",
            events: ["Kept(id, detail)"],
            tests: [],
          },
        ],
      },
    ],
    notes: {},
  })
  const [first, ...later] = called.boxes.filter((b) => b.name === "Answered")
  const command = called.boxes.find((b) => b.name === "Ask" && b.kind === "command")
  const gear = called.boxes.find((b) => b.name === "Keep" && b.kind === "automation")
  assert.ok(first && command && gear)
  assert.equal(first.kind, "external")
  assert.equal(first.column, 0)
  assert.ok(!first.compact)
  const lane = called.rows.find((r) => first.y >= r.y && first.y + first.h <= r.y + r.h)
  assert.equal(lane?.id, "actor:remote")
  assert.deepEqual(
    called.rows.map((r) => r.id),
    ["actor:user", "actor:system", "middle", "stream:events", "actor:remote"],
    "an outside system's lane is beneath our streams",
  )
  assert.ok(called.edges.some((e) => e.from === command.id && e.to === first.id))
  assert.deepEqual(later, [])
  const trigger = called.edges.find((e) => e.from === first.id && e.to === gear.id)
  assert.ok(trigger)
  const frame = bounds(called, { column: gear.column })
  assert.ok(frame && frame.y + frame.h >= first.y + first.h)
  assert.deepEqual(trigger.points[0], [first.x + first.w, first.y + first.h / 2])
  assert.equal(trigger.track, undefined)
  const translation = called.boxes.filter((box) => box.column === 1)
  assert.deepEqual(
    sliceRows(called, translation).map(({ box }) => box.kind),
    ["external", "automation", "command", "event"],
  )
})

test("a call reads command, external event, the event of ours that keeps its answer, so the command draws no arrow to that event", () => {
  const out = layout({
    name: "x",
    description: "",
    actors: [
      { id: "user", name: "User", type: "user" },
      { id: "remote", name: "Remote", type: "external" },
    ],
    aggregates: [{ id: "events", name: "Events" }],
    chapters: [
      {
        name: "Ch",
        slices: [
          {
            name: "Ask",
            actor: "user",
            aggregate: "events",
            ui: "Ask",
            command: "Ask(id)",
            events: ["Kept(id, detail)", "Logged(id)"],
            calls: [{ actor: "remote", event: "Answered(id, detail)", kept: ["Kept"] }],
            tests: [],
          },
        ],
      },
    ],
    notes: {},
  })
  const box = (name: string) => out.boxes.find((b) => b.name === name && b.kind !== "ui")
  const [command, kept, logged, answered] = [
    box("Ask"),
    box("Kept"),
    box("Logged"),
    box("Answered"),
  ]
  assert.ok(command && kept && logged && answered)
  const edge = (from: string, to: string) => out.edges.find((e) => e.from === from && e.to === to)
  assert.equal(edge(command.id, kept.id), undefined, "the answer reaches it through the call")
  const answer = edge(answered.id, kept.id)
  assert.ok(answer)
  assert.deepEqual(answer.points[0], [answered.x, answered.y + answered.h / 2])
  assert.ok(!blocked(answer.points, out.boxes, [], []))
  assert.ok(edge(command.id, logged.id), "an event that keeps no answer is the command's own")
  const call = edge(command.id, answered.id)
  assert.ok(call?.points?.every(([x]) => x >= kept.x + kept.w))
  assert.deepEqual(
    sliceRows(out, out.boxes).map(({ box }) => box.name),
    ["Ask", "Ask", "Answered", "Kept", "Logged"],
  )
})

test("a command's outcomes stand side by side in their lane, each joined to the command", () => {
  const both = layout({
    name: "x",
    description: "",
    actors: [{ id: "user", name: "User", type: "user" }],
    aggregates: [{ id: "notes", name: "Notes" }],
    chapters: [
      {
        name: "Ch",
        slices: [
          {
            name: "SyncNote",
            actor: "user",
            aggregate: "notes",
            command: "SyncNote(noteId)",
            events: ["NoteSynced(noteId)", "SyncFailed(noteId, reason)"],
            tests: [],
          },
        ],
      },
    ],
    notes: {},
  })
  const [synced, failed] = both.boxes.filter((b) => b.kind === "event")
  const command = both.boxes.find((b) => b.kind === "command")
  const column = both.columns[0]
  assert.ok(synced && failed && command && column)
  assert.equal(synced.y, failed.y)
  assert.ok(synced.x + synced.w < failed.x, "apart, left to right")
  assert.ok(synced.x >= column.x && failed.x + failed.w <= column.x + column.w)
  assert.equal(command.x + command.w / 2, column.x + column.w / 2, "the command is centred above")
  assert.equal(sliceHeader(column, 1, 8).textX, 0, "the heading spans both outcomes")
  for (const outcome of [synced, failed])
    assert.ok(both.edges.some((e) => e.from === command.id && e.to === outcome.id))
})

test("wrap breaks at words, and splits only a word wider than a line", () => {
  const chars = (s: string) => s.length
  assert.deepEqual(wrap("Adding a fourth item is rejected", 20, chars), [
    "Adding a fourth item",
    "is rejected",
  ])
  assert.equal(
    wrap("abcdefghijklmnopqrstuvwxyz", 10, chars).join("|"),
    "abcdefghij|klmnopqrst|uvwxyz",
  )
  assert.deepEqual(wrap("Duplicate list name rejected", 26, chars), [
    "Duplicate list name",
    "rejected",
  ])
})

test("a title wraps by the width its font draws it, and a table header is cut to fit", () => {
  // Wider than a guess of 6.6px a character: the browser draws "Move Member Workspace" 157.5px wide.
  const wide = (text: string) => text.length * 7.5
  for (const name of [
    "LockScreenNotification",
    "MoveMemberWorkspace",
    "Supercalifragilisticexpialidocious",
  ]) {
    const title = titled({ name }, CARD_W, false, wide)
    for (const line of title) assert.ok(wide(line) <= CARD_W - 24, line)
    assert.equal(title.join("").replaceAll(" ", ""), name)
  }
  const [only] = fitColumns(["aVeryLongColumnNameThatCannotFit"], 60, measure).columns
  assert.ok(only && only.w <= 60)
})

test("a name that cannot wrap far enough is cut to its lines, ending in an ellipsis", () => {
  const chars = (s: string) => s.length
  assert.deepEqual(fitLines("Create List From Every Household", 20, 1, chars), [
    "Create List From…",
  ])
  assert.deepEqual(fitLines("Create List From Every Household", 20, 2, chars), [
    "Create List From",
    "Every Household",
  ])
  assert.deepEqual(fitLines("Supercalifragilistic", 10, 1, chars), ["Supercali…"])
  assert.deepEqual(fitLines("Create List From Every", 16, 1, chars), ["Create List Fro…"])
})

test("a loose declaration is a column after the story, with no heading, its card in its lane", () => {
  const storm = layout({
    ...model,
    loose: [
      { kind: "event", element: "Started(id)", aggregate: "lists" },
      { kind: "command", element: "Start(id)", aggregate: "lists" },
    ],
    messages: [
      { kind: "warning", message: "Started: nothing records it.", element: "Started" },
      {
        kind: "warning",
        message: "ListCreated (CreateList): unused.",
        element: "ListCreated",
        slice: "create-list",
      },
    ],
  })
  const last = storm.chapters.length - 1
  assert.equal(storm.chapters[last]?.title, "")
  const cols = storm.columns.filter((c) => c.chapter === last)
  assert.deepEqual(
    cols.map((c) => c.title),
    ["Started", "Start"],
  )
  assert.ok(cols.every((c) => c.x >= (storm.chapters[last - 1]?.x ?? 0)))
  const rows = new Map(storm.rows.map((r) => [r.id, r]))
  const inRow = (b: Box, id: string) => {
    const r = rows.get(id)
    return r !== undefined && b.y >= r.y && b.y + b.h <= r.y + r.h
  }
  const started = storm.boxes.find((b) => b.name === "Started")
  const start = storm.boxes.find((b) => b.name === "Start")
  assert.ok(started && start)
  assert.ok(inRow(started, "stream:lists"))
  assert.ok(inRow(start, "middle"))
  // A warning marks its element's card and its slice's column; a loose one's is its own column.
  assert.equal(started.mark, "warning")
  assert.equal(start.mark, undefined)
  assert.equal(cols[0]?.mark, "warning")
  assert.equal(cols[1]?.mark, undefined)
  assert.equal(storm.columns[0]?.mark, "warning")
  assert.equal(storm.boxes.find((b) => b.name === "ListCreated")?.mark, "warning")
  assert.equal(storm.model.mark, undefined)
})

// A message as the feed carries it, about an element in a slice.
const said = (
  kind: Message["kind"],
  element: string,
  slice?: string,
  message = `${element}: ${kind}.`,
): Message => ({
  kind,
  message,
  element,
  ...(slice !== undefined && { slice }),
})

test("the strongest message marks its slice, and its card in that slice only; one in no slice is the model's", () => {
  const marked = layout({
    ...model,
    messages: [
      said("error", "ItemCompleted", "complete-item"),
      said("warning", "ListScreen", "complete-item"),
      said("warning", "ListDeleted", "delete-list"),
      said("warning", "Lists"),
    ],
  })
  const column = (name: string) => marked.columns.find((c) => c.slice.name === name)
  assert.equal(column("CompleteItem")?.mark, "error", "an error over a warning")
  assert.equal(column("DeleteList")?.mark, "warning")
  assert.equal(column("CreateList")?.mark, undefined)
  const screens = marked.boxes.filter((b) => b.name === "ListScreen")
  assert.ok(screens.length > 1)
  assert.deepEqual(
    screens.map((b) => b.mark),
    screens.map((b) => (b.column === column("CompleteItem")?.index ? "warning" : undefined)),
  )
  assert.deepEqual(
    marked.model.messages.map((m) => m.element),
    ["Lists"],
  )
  assert.equal(marked.model.mark, "warning")
})

test("a slice's messages group under their element with its kind, errors first", () => {
  const screen = said("warning", "ListScreen", "complete-item")
  const unsourced = said("error", "ItemCompleted", "complete-item")
  const unspecified = said("warning", "ItemCompleted", "complete-item")
  assert.deepEqual(grouped([screen, unspecified, unsourced], out.boxes), [
    { element: "ItemCompleted", kind: "event", messages: [unsourced, unspecified] },
    { element: "ListScreen", kind: "ui", messages: [screen] },
  ])
  // An automation is named after its slice; a command of that name is what is meant.
  assert.equal(grouped([said("error", "AddItem", "add-item")], out.boxes)[0]?.kind, "command")
  assert.deepEqual(grouped([said("warning", "Lists"), said("error", "")], out.boxes), [
    { element: "", messages: [said("error", "")] },
    { element: "Lists", messages: [said("warning", "Lists")] },
  ])
})

test("a message reads as its problem: not where it is, the name its group shows or the fix, and its fields cut out", () => {
  const unsourced = {
    ...said(
      "error",
      "ItemCompleted",
      "complete-item",
      "Todo › CompleteItem  ItemCompleted: userId has no source. Add userId to a step before .event(), or set it in the mapping.",
    ),
    fields: ["userId"],
  }
  assert.deepEqual(wording(unsourced), [
    { text: "userId", field: true },
    { text: " has no source" },
  ])
  assert.deepEqual(
    wording(
      said(
        "warning",
        "ListDeleted",
        "delete-list",
        "Todo › DeleteList  ListDeleted: missing specification. Add a .spec whose then has ListDeleted(…).",
      ),
    ),
    [{ text: "missing specification" }],
  )
  assert.deepEqual(
    wording(
      said("warning", "", undefined, "index.ts:3  A slice is empty. Start it with .command()."),
    ),
    [{ text: "A slice is empty" }],
  )
})

test("E visits the model's errors, then each slice with an error in order, and wraps; Shift-E goes back; W does the same for warnings", () => {
  const errors = layout({
    ...model,
    messages: [
      said("error", "TodoList", "todo-list"),
      said("error", "ItemCompleted", "complete-item"),
      said("error", "ItemCompleted", "complete-item"),
      said("warning", "ListDeleted", "delete-list"),
      said("error", ""),
    ],
  })
  const walk = (delta: 1 | -1) => {
    const seen: (number | "model" | undefined)[] = []
    let at: number | "model" | null = null
    for (let i = 0; i < 4; i++) {
      const next = nextMark(errors, "error", at, delta)
      seen.push(next)
      at = next ?? null
    }
    return seen
  }
  assert.deepEqual(walk(1), ["model", 2, 5, "model"])
  assert.deepEqual(walk(-1), [5, 2, "model", 5])
  assert.equal(nextMark(errors, "error", 3, 1), 5, "from a slice with none, the next one with one")
  assert.equal(nextMark(out, "error", null, 1), undefined, "nowhere to go")
  const warned = errors.columns.find((c) => c.messages.some((m) => m.kind === "warning"))?.index
  assert.equal(nextMark(errors, "warning", null, 1), warned, "W goes to the slice with a warning")
})

test("a feed with only a warnings list, from before errors were split out, marks them as warnings", () => {
  const old = read({
    name: "x",
    model: { slices: [] },
    warnings: [{ message: "Started: nothing records it.", element: "Started" } as Message],
  })
  assert.deepEqual(
    old.messages?.map((m) => m.kind),
    ["warning"],
  )
  assert.equal(layout(old).model.mark, "warning")
})

test("the slices in no chapter are the nameless chapter, with no heading", () => {
  const slice = model.chapters[0]?.slices[0]
  assert.ok(slice)
  const storm = layout({ ...model, chapters: [...model.chapters, { name: "", slices: [slice] }] })
  assert.equal(storm.chapters.at(-1)?.title, "")
  assert.equal(storm.columns.at(-1)?.chapter, storm.chapters.length - 1)
})

test("every actor gets a lane, and cards in one lane share a top edge", () => {
  const withIdle = layout({
    ...model,
    actors: [...model.actors, { id: "bartender", name: "Bartender", type: "user" }],
  })
  assert.ok(withIdle.rows.some((r) => r.id === "actor:bartender" && r.label === "Bartender"))
  for (const row of out.rows) {
    const tops = new Set(out.boxes.filter((b) => rowOf(b)?.id === row.id).map((b) => b.y))
    assert.ok(tops.size <= (row.kind === "middle" ? 2 : 1), `${row.id} has ${tops.size} top edges`)
  }
})

test("the header's path names the model, then the selected chapter, the slice and the card", () => {
  const text = (path: ReturnType<typeof crumbs>) => path.map((c) => c.text).join(" › ")
  assert.deepEqual(crumbs("Todo", out, null), [{ level: "model", text: "Todo", to: null }])
  assert.deepEqual(crumbs("Todo", out, { chapter: 0 }), [
    { level: "model", text: "Todo", to: null },
    { level: "chapter", text: "List Management", to: { chapter: 0 } },
  ])
  assert.deepEqual(crumbs("Todo", out, { column: 1 }), [
    { level: "model", text: "Todo", to: null },
    { level: "chapter", text: "List Management", to: { chapter: 0 } },
    { level: "slice", text: "Add Item", to: { column: 1 } },
  ])
  assert.equal(
    text(crumbs("Todo", out, { column: 1, kind: "command", name: "AddItem" })),
    "Todo › List Management › Add Item › Command",
  )
  const added = out.boxes.find((b) => b.column === 1 && b.kind === "event")
  assert.ok(added)
  assert.equal(
    text(crumbs("Todo", out, { column: 1, kind: added.kind, name: added.name })),
    "Todo › List Management › Add Item › Item Added",
  )
  const loose = { ...(out.columns[1] as Column), index: 0, chapter: out.chapters.length }
  const bare = {
    ...out,
    chapters: [...out.chapters, { name: "", title: "", x: 0, w: 0 }],
    columns: [loose],
  }
  assert.equal(text(crumbs("Todo", bare, { column: 0 })), "Todo › Add Item")
})

test("the URL hash records a chapter, a slice, a card or the model, and reads back the same", () => {
  const selections = [
    null,
    "model",
    { chapter: 2 },
    { column: 3 },
    { column: 3, kind: "event", name: "Item Added" },
  ] as const
  for (const sel of selections) assert.deepEqual(fromHash(hashOf(sel)), sel)
  assert.equal(hashOf({ chapter: 2 }), "#ch2")
})

test("a value shows each UUID in it by its first group, and anything else as it is", () => {
  assert.equal(
    shortIds(
      "{id: 6F1C2D4E-0B9A-4C3D-8E7F-1A2B3C4D5E6F, by: 0b9a4c3d-6f1c-2d4e-8e7f-1a2b3c4d5e6f}",
    ),
    "{id: 6F1C2D4E, by: 0b9a4c3d}",
  )
  assert.equal(shortIds("list-1"), "list-1")
  assert.equal(shortIds("6f1c2d4e-0b9a-4c3d-8e7f"), "6f1c2d4e-0b9a-4c3d-8e7f")
})

test("a slice's bounds include its cards, rail notes and outgoing turns", () => {
  const col = out.columns.find((c) => c.notes?.length)
  assert.ok(col, "a slice with a rail")
  const items = [...out.boxes.filter((b) => b.column === col.index), ...(col.notes ?? [])]
  const turns = out.edges.filter(
    (e) => byId.get(e.from)?.column === col.index && e.points.length > 2,
  )
  assert.ok(turns.length)
  const b = bounds(out, { column: col.index })
  assert.deepEqual(b, {
    x: col.x,
    y: out.nameY,
    w: col.w,
    h:
      Math.max(...items.map((i) => i.y + i.h), ...turns.map((e) => e.points[1]?.[1] ?? 0)) -
      out.nameY,
  })
  const note = col.notes?.at(-1)
  assert.ok(note && b && note.y + note.h <= b.y + b.h, "the rail's last note is inside")
})

test("a chapter's bounds take in all its slices and the notes above its band", () => {
  const noted = layout({
    ...model,
    notes: { ...model.notes, ListManagement: [{ text: "Owned.", kind: "info" }] },
  })
  const ci = noted.chapters.findIndex((c) => c.name === "ListManagement")
  const chapter = noted.chapters[ci]
  const slices = noted.columns.filter((c) => c.chapter === ci)
  const b = bounds(noted, { chapter: ci })
  assert.ok(chapter?.notes?.[0] && b && slices.length > 1)
  assert.equal(b.x, slices[0]?.x)
  assert.equal(b.x + b.w, (slices.at(-1)?.x ?? 0) + (slices.at(-1)?.w ?? 0))
  assert.equal(b.y, chapter.notes[0].y, "from the chapter's notes")
  for (const s of slices) {
    const slice = bounds(noted, { column: s.index })
    assert.ok(slice && slice.y + slice.h <= b.y + b.h, `${s.label} is inside`)
  }
})

test("note navigation includes draft slices without cards", () => {
  const draft = structuredClone(model)
  const chapter = draft.chapters[0]
  assert.ok(chapter)
  const column = chapter.slices.length
  const text = "Who starts this step?"
  chapter.slices.push({
    name: "Pending",
    actor: "",
    aggregate: "",
    tests: [],
    notes: [{ kind: "question", text }],
  })
  assert.deepEqual(nextNote(layout(draft), { column }, undefined, 1), { to: { column }, index: 0 })
})

test("stepping through notes on an unannotated model does nothing", () => {
  const empty = layout({ ...model, notes: {} })
  assert.equal(nextNote(empty, null, undefined, 1), undefined)
  assert.equal(nextNote(empty, { column: 0 }, undefined, -1), undefined)
})

test("a screen shared by two actors is one note stop in both directions", () => {
  const shared = structuredClone(model)
  const slice = shared.chapters[0]?.slices[0]
  assert.ok(slice)
  slice.actors = [slice.actor, "guest"]
  slice.screen = "ListForm"
  shared.notes.ListForm = [{ kind: "question", text: "Who may submit?" }]
  const board = layout(shared)
  const first = nextNote(board, null, undefined, 1)
  assert.ok(first)
  assert.equal(hashOf(first.to), "#c0/ui/ListForm")
  for (const delta of [1, -1] as const) {
    const other = nextNote(board, first.to, first.index, delta)
    assert.ok(other)
    assert.equal(hashOf(other.to), "#c0/event/ListCreated")
  }
})

test("notes follow chapters, slices and original cards once in either direction", () => {
  const noted = layout({
    ...model,
    notes: {
      ListManagement: [{ kind: "info", text: "Chapter context" }],
      ItemAdded: [{ kind: "question", text: "How many items?" }],
    },
    chapters: model.chapters.map((chapter) => ({
      ...chapter,
      slices: chapter.slices.map((slice) =>
        slice.name === "AddItem"
          ? { ...slice, notes: [{ kind: "critical", text: "Limit required" }] }
          : slice,
      ),
    })),
  })
  const additions = noted.columns.filter((c) => c.label === "AddItem")
  assert.equal(additions.length, 2)
  const order = [
    "#ch0",
    `#c${additions[0]?.index}`,
    `#c${additions[0]?.index}/event/ItemAdded`,
    `#c${additions[1]?.index}`,
  ]
  for (const delta of [1, -1] as const) {
    const expected = delta > 0 ? order : order.toReversed()
    let stop = nextNote(noted, null, undefined, delta)
    for (const hash of [...expected, expected[0]]) {
      assert.ok(stop)
      assert.equal(hashOf(stop.to), hash)
      stop = nextNote(noted, stop.to, stop.index, delta)
    }
  }
  assert.equal(hashOf(nextNote(noted, { column: 0 }, undefined, 1)?.to ?? null), order[1])
  assert.equal(hashOf(nextNote(noted, { column: 0 }, undefined, -1)?.to ?? null), order[0])
})

test("a slice's navigation row shows the kind of its most serious note", () => {
  const notes = [
    { text: "Why?", kind: "info" as const },
    { text: "Who may?", kind: "question" as const },
  ]
  const chapters = model.chapters.map((c) => ({
    ...c,
    slices: c.slices.map((s) => (s.name === "AddItem" ? { ...s, notes } : s)),
  }))
  const noted = layout({ ...model, chapters })
  assert.equal(noted.columns.find((c) => c.label === "AddItem")?.note, "question")
  assert.equal(out.columns.find((c) => c.label === "AddItem")?.note, undefined)
})

test("parallel arrows, slice outlines and swimlane dividers share the same spacing", () => {
  const lines = out.columns.flatMap((col) =>
    [col.x + SLICE_INSET, col.x + col.w - SLICE_INSET].map((x): Pt[] => [
      [x, 0],
      [x, out.height],
    ]),
  )
  for (const row of out.rows)
    lines.push([
      [0, row.y],
      [out.width, row.y],
    ])
  for (const scale of [1, 0.81, 0.686, 0.4, MIN_NAME_WIDTH / CARD_W]) {
    const drawing = scale === 1 ? out : summaryDrawing(out, scale, measure)
    const reserved = [...lines]
    for (const e of drawing.edges) {
      assert.ok(
        !blocked(e.points, [], [], reserved, LINE_SPACING),
        `${e.from} to ${e.to} at ${scale}`,
      )
      reserved.push(e.points)
    }
  }
})

test("the title icon and final field share the card inset", () => {
  for (const box of out.boxes) {
    const card = face(box)
    const first = card.fields[0]
    const last = card.fields.at(-1)
    if (!first || !last) continue
    const header = cardHeader(box, 1)
    assert.equal(header.y - ICON_SIZE / 2, PAD)
    assert.equal(card.h - last.y, PAD)
    assert.equal(last.y - first.y, (card.fields.length - 1) * FIELD_H)
    assert.equal(
      first.y - FIELD_BASELINE,
      2 * PAD + ICON_SIZE + (box.title.length - 1) * TITLE_LINE,
    )
  }
})

test("chapter bands show the plain name or its number when space runs out", () => {
  const band = (w: number) =>
    chapterBand({ name: "Lists", title: "Lists", x: 0, w }, 1, measure, "12")
  assert.equal(band(200).text, "Lists")
  assert.equal(band(measure("Lists", "summary") + 2 * SUMMARY_PAD).text, "Lists")
  assert.equal(band(24).text, "12")
  assert.equal(band(5).font, null)
})

test("chapter headings stay on the visible part of their rule when panned", () => {
  const chapter = { name: "Automations", title: "Automations", x: LABEL_W, w: COL_W }
  const band = chapterBand(chapter, 1, measure, "3", 220, 350)
  assert.equal(band.x, 220 + SUMMARY_PAD)
  assert.equal(band.room, 130 - 2 * SUMMARY_PAD)
  assert.equal(band.font, "chapter")
  assert.equal(chapterBand(chapter, 1, measure, "3", 220, 237).text, "3")
  assert.equal(chapterBand(chapter, 1, measure, "3", 500, 600).font, null)
})

test("zoom holds a common anchor and a long pan preserves the scale", () => {
  const from = { x: 0, y: 0, k: 1 }
  const to = { x: 100, y: 50, k: 0.5 }
  const zoom = (t: number) => cameraMove(from, to, t)
  assert.deepEqual(zoom(0), from)
  assert.deepEqual(zoom(1), to)
  for (const t of [0.1, 0.5, 0.9]) {
    const view = zoom(t)
    assert.ok(Math.abs(view.x + 200 * view.k - 200) < 1e-8)
    assert.ok(Math.abs(view.y + 100 * view.k - 100) < 1e-8)
  }
  assert.equal(cameraMove(from, { ...from, x: -2000 }, 0.5).k, 1)
})

test("a fitted slice fills the viewport top to bottom, centred, no closer than MAX_ZOOM", () => {
  const scope = { column: out.columns.findIndex((c) => c.label === "AddItem") }
  for (const h of [800, 1000]) {
    const v = fitTo(out, scope, { w: 1200, h }, measure)
    assert.ok(v)
    const b = bounds(layoutForView(out, v, 1200), scope)
    assert.ok(b)
    const titleHeight = zoomLevel(v.k) === "detail" ? v.k * NAME_H : nameHeight(v.k)
    const top = v.y + v.k * (b.y + NAME_H) - titleHeight
    assert.ok(Math.abs(top - 24) < 1e-9, "slice name at the margin")
    assert.ok(Math.abs(v.y + v.k * (b.y + b.h) - (h - 24)) < 1e-9, "bottom card at the margin")
    assert.ok(
      Math.abs(v.x + v.k * (b.x + b.w / 2) - (1200 + gutter(v.k)) / 2) < 1e-9,
      "centred beside the lane labels",
    )
  }
  assert.equal(fitTo(out, scope, { w: 1e5, h: 1e5 }, measure)?.k, MAX_ZOOM)
})

test("Fit spends only spare height and keeps the same cards and route order", () => {
  const w = 600
  const height = (h: number) => {
    const view = fitTo(out, null, { w, h }, measure)
    assert.ok(view)
    const board = layoutForView(out, view, w)
    assert.ok(view.y + board.height * view.k <= h - FIT_MARGIN + 0.001)
    assert.deepEqual(
      board.boxes.map(({ y, h, ...card }) => card),
      out.boxes.map(({ y, h, ...card }) => card),
    )
    for (const edge of board.edges) {
      if (!edge.track) continue
      const a = edge.points[0]
      const turn = edge.points[1]
      assert.ok(a && turn)
      const row = board.rows.find((r) => a[1] >= r.y && a[1] < r.y + r.h)
      assert.ok(row)
      assert.ok(Math.abs(row.y + row.h - turn[1] - edge.track * board.trackSpacing) < 0.001)
    }
    return { board, view }
  }
  const short = height(240)
  const tall = height(900)
  assert.equal(short.board, out)
  assert.ok(tall.board.height > out.height)
  assert.equal(tall.board.trackSpacing * tall.view.k, out.routeTarget)
  const partial = height(
    Math.floor(((tall.board.height + out.height) * tall.view.k) / 2) + 2 * FIT_MARGIN + NAME_H,
  )
  assert.equal(partial.view.k, tall.view.k)
  assert.ok(partial.board.height > out.height && partial.board.height < tall.board.height)
})

test("zooming from Fit keeps the same card or horizontal run under the pointer", () => {
  const size = { w: 600, h: 900 }
  const view = fitTo(out, null, size, measure)
  assert.ok(view?.spread)
  const board = layoutForView(out, view, size.w)
  const anchors = (drawing: typeof board) => [
    ...drawing.boxes.map((card) => card.y + card.h / 2),
    ...drawing.edges.flatMap((e) => (e.track && e.points[1] ? [e.points[1][1]] : [])),
  ]
  for (const [i, y] of anchors(board).entries()) {
    const py: number = view.y + y * view.k
    const next = zoomAt(out, view, 1, 0, py)
    const anchor = anchors(layoutForView(out, next, size.w))[i]
    assert.ok(anchor !== undefined && Math.abs(next.y + anchor * next.k - py) < 0.001)
  }
})

test("focused lanes make room for every card as it scrolls into view", () => {
  const size = { w: 819, h: 843 }
  const focused = fitTo(out, { column: 2 }, size, measure)
  assert.ok(focused?.focus)
  for (const { x } of out.columns) {
    const view = { ...focused, x: gutter(focused.k) - x * focused.k }
    const board = layoutForView(out, view, size.w)
    for (const card of board.boxes) {
      if (card.x + card.w <= x || card.x * view.k + view.x >= size.w) continue
      const lane = board.rows.find((r) => card.y >= r.y && card.y < r.y + r.h)
      assert.ok(lane && card.y + card.h <= lane.y + lane.h - LANE_PAD, card.name)
    }
  }
})

test("focusing a slice keeps full cards even when its fitted zoom normally hides fields", () => {
  for (const size of [
    { w: 819, h: 843 },
    { w: 390, h: 390 },
  ]) {
    const overview = fitTo(out, null, size, measure)
    assert.ok(overview)
    assert.equal(cardLevel(overview), zoomLevel(overview.k))
    let previous: View | undefined
    for (const { index } of out.columns) {
      const view = fitTo(out, { column: index }, size, measure)
      assert.ok(view)
      assert.equal(cardLevel(view), "detail")
      assert.equal(labelScales(view.k, cardLevel(view)).card, 1)
      assert.equal(cardLevel({ ...view, k: view.k * 1.25 }), "detail")
      assert.equal(cardLevel({ ...view, k: view.k * 0.8 }), cardLevel({ k: view.k * 0.8 }))
      if (previous) {
        for (const t of [0.1, 0.5, 0.9])
          assert.equal(cardLevel(cameraMove(previous, view, t)), "detail")
      }
      previous = view
    }
  }
})

test("overview, names and detail follow the space available for text", () => {
  assert.deepEqual([0.18, 0.45, 1].map(zoomLevel), ["overview", "names", "detail"])
})

test("zooming into detail keeps headings legible without moving the slice outline", () => {
  for (const k of [0.2, 0.8, 0.99, 1, 1.25]) {
    const { label, card } = labelScales(k)
    assert.equal(k / label, Math.max(1, k), "labels stop shrinking at their natural size")
    const scale = cardLevel({ k }) === "detail" ? k : 1
    assert.equal(k / card, scale, "full cards scale with the model")
  }
})

test("fields and role icons share the same transition on full and reference cards", () => {
  const threshold = (2 * SUMMARY_LINE) / (2 * PAD + ICON_SIZE)
  for (const k of [threshold - 0.001, threshold, 0.8, 1]) {
    const detail = k >= threshold
    assert.equal(cardLevel({ k }), detail ? "detail" : "names")
    for (const w of [CARD_W, REF_W]) {
      const box = { w, h: 2 * PAD + ICON_SIZE, title: ["Item"] }
      assert.equal(cardHeader(box, labelScales(k).card).icon > 0, detail)
    }
  }
})

test("the first slice starts beyond the lane label fade", () => {
  assert.ok(out.columns[0] && out.columns[0].x >= LABEL_W + LANE_FADE)
})

test("fit keeps the first column clear of the readable lane names on a phone", () => {
  const v = fitTo(out, null, { w: 390, h: 730 }, measure)
  assert.ok(v)
  assert.ok(v.x + v.k * LABEL_W >= gutter(v.k))
  assert.ok(v.x + v.k * out.width <= 390)
})

test("an event and its direct connections fit together when every name is readable", () => {
  const card = out.boxes.find((b) => b.name === "ItemAdded" && !b.compact)
  assert.ok(card)
  const edges = out.edges.filter((e) => e.from === card.id || e.to === card.id)
  assert.ok(edges.length >= 4)
  const viewport = { w: 819, h: 843 }
  const v = fitTo(out, card, viewport, measure)
  assert.ok(v)
  for (const edge of edges) {
    for (const id of [edge.from, edge.to]) {
      const box = byId.get(id)
      assert.ok(box)
      assert.ok(v.k * box.w >= MIN_NAME_WIDTH)
      assert.ok(v.x + v.k * box.x >= gutter(v.k) + FIT_MARGIN - 1e-6)
      assert.ok(v.x + v.k * (box.x + box.w) <= viewport.w - FIT_MARGIN + 1e-6)
    }
    for (const [x, y] of edge.points) {
      assert.ok(v.y + v.k * y >= FIT_MARGIN && v.y + v.k * y <= viewport.h - FIT_MARGIN)
      assert.ok(v.x + v.k * x >= gutter(v.k) && v.x + v.k * x <= viewport.w)
    }
  }
  const wideText = (s: string) => measure(s, "summary") * 5
  for (const [size, metrics] of [
    [{ w: 390, h: 390 }, measure],
    [viewport, wideText],
  ] as const) {
    const fallback = fitTo(out, card, size, metrics)
    assert.ok(fallback)
    assert.equal(zoomLevel(fallback.k), "detail")
    assert.ok(fallback.x + card.x * fallback.k >= gutter(fallback.k))
  }
})

test("a phone can show a command with its screen and outcome at reading size", () => {
  const card = out.boxes.find((b) => b.kind === "command")
  assert.ok(card)
  const v = fitTo(out, card, { w: 390, h: 390 }, measure)
  assert.ok(v)
  const peers = out.edges.filter((e) => e.from === card.id || e.to === card.id)
  assert.ok(peers.length >= 2)
  const { boxes } = summaryDrawing(out, v.k, measure)
  for (const b of boxes.filter((box) => peers.some((e) => e.from === box.id || e.to === box.id))) {
    assert.ok(b.w * v.k >= MIN_NAME_WIDTH)
    assert.equal(b.title.join("").replaceAll(" ", ""), b.name)
    assert.ok(v.x + v.k * b.x >= gutter(v.k))
    assert.ok(v.x + v.k * (b.x + b.w) <= 390)
    assert.ok(v.y + v.k * b.y >= 0)
    assert.ok(v.y + v.k * (b.y + b.h) <= 390)
  }
})

test("fit model centres the whole board and caps zoom at actual size", () => {
  const viewport = { w: out.width * 2, h: out.height * 2 }
  assert.deepEqual(fitTo(out, null, viewport, measure), {
    x: out.width / 2,
    y: out.height / 2,
    k: 1,
  })
})

test("a narrow viewport fits the slice beside the pinned lane labels", () => {
  const scope = { column: out.columns.findIndex((c) => c.label === "AddItem") }
  const b = bounds(out, scope)
  const v = fitTo(out, scope, { w: 390, h: 800 }, measure)
  assert.ok(b && v)
  assert.ok(v.x + v.k * b.x >= v.k * LABEL_W)
  assert.ok(v.x + v.k * (b.x + b.w) <= 390)
})

test("a slice also uses the lane its trigger comes from", () => {
  const lanes = (scope: Parameters<typeof usedLanes>[1]) => {
    const used = usedLanes(out, scope)
    return out.rows.filter((r) => used.has(r.id)).map((r) => r.label)
  }
  const column = (label: string) => ({ column: out.columns.findIndex((c) => c.label === label) })
  assert.deepEqual(lanes(column("AddItem")), ["User", "Interaction", "Items"])
  assert.deepEqual(lanes(column("ListCompleter")), ["Automations", "Interaction", "Lists", "Items"])
  const chapter = out.chapters.findIndex((c) => c.name === "ListManagement")
  assert.deepEqual(lanes({ chapter }), ["User", "Interaction", "Lists", "Items"])
})

test("a lane grows to hold the notes beside its cards, so none overflows its lane", () => {
  const said = (kind: "info" | "question" | "critical") => ({
    text: "A note long enough to take more than one line.",
    kind,
  })
  const noted = layout({
    ...model,
    notes: { ...model.notes, ItemAdded: [said("info"), said("question"), said("critical")] },
  })
  const items = noted.rows.find((r) => r.label === "Items")
  const plain = out.rows.find((r) => r.label === "Items")
  assert.ok(items && plain && items.h > plain.h, "the Items lane grew")
  for (const col of noted.columns)
    for (const n of col.notes ?? [])
      assert.ok(
        noted.rows.some((r) => r.y <= n.y && n.y + n.h <= r.y + r.h - LANE_PAD),
        `a note in ${col.label} stays inside a lane`,
      )
})

test("service ownership leaves card geometry unchanged in the Interaction lane", () => {
  const middle = out.rows.find((r) => r.id === "middle")
  assert.equal(middle?.label, "Interaction")
  const copy = structuredClone(model)
  for (const chapter of copy.chapters)
    for (const slice of chapter.slices) if (slice.ui) slice.ui = slice.ui.replace(/^[^/]+\//, "")
  assert.deepEqual(layout(copy).boxes, out.boxes)
})

test("what is said about a declaration in no slice stands on its column and its card, not the model", () => {
  const copy: Board = JSON.parse(JSON.stringify(model))
  copy.chapters.push({
    name: "",
    slices: [
      {
        id: "orphan",
        name: "Orphan",
        actor: "",
        aggregate: copy.chapters[0]?.slices[0]?.aggregate ?? "",
        tests: [],
        events: ["Orphan(id)"],
      },
    ],
  })
  copy.messages = [said("error", "Orphan")]
  const out = layout(copy)
  const column = out.columns.find((c) => c.slice.id === "orphan")
  assert.deepEqual(
    column?.messages.map((m) => m.element),
    ["Orphan"],
  )
  assert.equal(column?.mark, "error")
  assert.equal(out.boxes.find((b) => b.name === "Orphan")?.mark, "error")
  assert.deepEqual(out.model.messages, [])
})

test("an arrow that goes round goes up the left side and down the right, clear of its arrowhead and of the routes already there", () => {
  const box = (y: number) => ({ x: 0, y, w: 10, h: 10 }) as Box
  const [above, below] = [box(0), box(100)]
  const up = around(below, above, [])
  assert.deepEqual(
    up.map(([x]) => x),
    [0, -16, -16, 0],
  )
  const down = around(above, below, [])
  assert.deepEqual(
    down.map(([x]) => x),
    [10, 26, 26, 10],
  )
  assert.equal(
    around(above, below, [], [down])[1]?.[0],
    26 + LINE_SPACING,
    "its own line beside the first",
  )
})
