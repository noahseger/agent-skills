import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { pathToFileURL } from "node:url"
import { chromium } from "playwright-core"
import { load } from "../../src/assemble.ts"
import { exportHtml } from "../../src/export.ts"
import { toFeed } from "../../src/spec.ts"
import { ICON_SIZE, KIND, MARK_R } from "../../viewer/src/layout.ts"

const dir = mkdtempSync(join(tmpdir(), "em-viewer-"))
const file = join(dir, "todo.html")
const chess = join(dir, "chess.html")
let browser
before(async () => {
  const model = JSON.parse(readFileSync("test/todo-app.json", "utf8"))
  writeFileSync(file, exportHtml("viewer/dist", JSON.stringify({ name: "Todo", model })))
  const feed = toFeed(await load(join(process.cwd(), "examples/otb-chess")))
  writeFileSync(chess, exportHtml("viewer/dist", JSON.stringify(feed)))
  browser = await chromium.launch({ channel: "chrome" })
})
after(async () => {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
})

async function open(t, width, height, hash = "#c1", html = file) {
  const page = await browser.newPage({
    viewport: { width, height },
    offline: true,
    colorScheme: "dark",
  })
  t.after(() => page.close())
  await page.goto(pathToFileURL(html).href + hash)
  await page.waitForSelector(".world .card")
  return page
}

test("the offline viewer follows system changes until the reader chooses a theme", async (t) => {
  const page = await open(t, 1440, 900)
  const background = () =>
    page.locator(".top").evaluate((el) => getComputedStyle(el).backgroundColor)
  const dark = await background()
  await page.emulateMedia({ colorScheme: "light" })
  const light = await background()
  assert.notEqual(light, dark)
  await page.getByRole("radio", { name: "Dark" }).press("Space")
  assert.equal(await background(), dark)
  await page.getByRole("radio", { name: /Default/ }).press("Space")
  assert.equal(await background(), light)
})

test("slice focus keeps both ends of the route vivid and matches the legend", async (t) => {
  const page = await open(t, 1584, 900, "#c8")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.keyboard.press("l")
  await page.locator(".legend").waitFor()
  const event = page.locator('.card.event[aria-label*="List Completed"]').first()
  const trigger = page.locator('.card.event[aria-label*="Item Completed"]').first()
  const other = page.locator('.card.event[aria-label*="Item Added"]').first()
  const fill = (card) => card.locator(".shape").evaluate((el) => getComputedStyle(el).fill)
  const swatch = page.locator(".swatch.event .icon")
  for (const theme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: theme })
    for (const mode of ["detail", "overview"]) {
      if (mode === "overview") await page.keyboard.press("f")
      await page.locator(`.world[data-level="${mode}"]`).waitFor()
      assert.equal(await fill(trigger), await fill(event))
      assert.notEqual(await fill(other), await fill(event))
      assert.equal(await fill(event), await swatch.evaluate((el) => getComputedStyle(el).backgroundColor))
    }
    await page.keyboard.press("f")
  }
})

// Keep the order directional. A light-on-dark inversion could otherwise pass the same ratio.
function darkInkContrast(elements) {
  const ctx = document.createElement("canvas").getContext("2d")
  const luminance = (color) => {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, (value) => {
      const c = value / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  return elements.map((el) => {
    const style = getComputedStyle(el)
    const card = el.closest(".card")
    const bg = card
      ? getComputedStyle(card.querySelector(".shape")).fill
      : getComputedStyle(el.ownerSVGElement).backgroundColor
    const ink = el.matches("rect") ? style.stroke : el.matches(".icon") ? style.color : style.fill
    return (luminance(bg) + 0.05) / (luminance(ink) + 0.05)
  })
}

test("dark mode keeps light cards and dark ink from Fit through field detail", async (t) => {
  const page = await open(t, 1152, 720, "")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.keyboard.press("l")
  await page.locator('.legend[data-level="overview"]').waitFor()
  const palette = () => page.evaluate((kinds) => kinds.map((kind) => {
    const shape = document.querySelector(".card." + kind + " .shape")
    const icon = getComputedStyle(document.querySelector(".swatch." + kind + " .icon"))
    return { fill: getComputedStyle(shape).fill, swatch: icon.backgroundColor, symbol: icon.color }
  }), Object.keys(KIND))
  const fit = await palette()
  for (const { fill, swatch } of fit) assert.equal(fill, swatch)
  await page.keyboard.press("0")
  await page.locator('.world[data-level="detail"]').waitFor()
  assert.deepEqual(await palette(), fit)
  const check = async (selector, minimum) => {
    const ratios = await page.locator(selector).evaluateAll(darkInkContrast)
    assert.ok(ratios.length && Math.min(...ratios) >= minimum, selector + " contrast " + Math.min(...ratios))
  }
  // A row's button is a control, light on the accent, as a form's button is.
  await check(".card .title, .card .field, .input text, .table :not(.button) > text", 4.5)
  await check(".card .icon", 3)
  await page.keyboard.press("Tab")
  await page.locator(".card .link").first().focus()
  await check(".card .link:focus-visible rect", 3)
})

test("Elements pairs the solid data flow arrow with the model's dashed read arrow", async (t) => {
  const page = await open(t, 1440, 900, "")
  await page.keyboard.press("l")
  const legend = page.getByRole("region", { name: "Legend" })
  const elements = legend.locator("section").filter({ hasText: "Elements" })
  await elements.waitFor()
  assert.deepEqual(await legend.locator("h3").allTextContents(), ["Elements", "Checks", "Notes"])
  const arrows = elements.locator("div:has(.edge)")
  assert.deepEqual(await arrows.allInnerTexts(), ["Data flow direction", "Query"])
  assert.equal(await arrows.first().locator(".edge:not(.dashed)").count(), 1)
  assert.equal(await arrows.last().locator(".edge.dashed").count(), 1)
})

test("filled legend symbols remain distinct from their swatches in Fit", async (t) => {
  const page = await open(t, 1152, 720, "", chess)
  await page.keyboard.press("l")
  await page.locator('.legend[data-level="overview"]').waitFor()
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme })
    const ratios = await page.locator(".swatch path[fill]").evaluateAll(darkInkContrast)
    assert.ok(ratios.length > 0 && Math.min(...ratios) >= 3, `${colorScheme} contrast: ${ratios}`)
  }
})

test("services appear only in Elements, including on a compact reference", async (t) => {
  const page = await open(t, 1440, 900, "#c6")
  assert.equal(await page.locator(".world .card").filter({ hasText: "TodoService" }).count(), 0)
  const elements = page.locator(".detail section").filter({ has: page.getByRole("heading", { name: "Elements" }) })
  const service = elements.locator(".connection:has(.service)")
  const check = async (method) => {
    assert.doesNotMatch(await page.locator(".detail h2").innerText(), /TodoService/)
    assert.equal(await service.locator(".named").innerText(), `TodoService/${method}`)
    assert.equal(await service.locator(".icon").count(), 0)
    assert.equal(await page.locator(".detail").getByText(/TodoService/).count(), 1)
  }
  await check("GetList")
  assert.deepEqual(await elements.locator(".connection .named").allTextContents(), [
    "Item Added", "Item Completed", "Item Deleted", "List Items", "List Screen", "TodoService/GetList",
  ])
  await elements.locator("button").filter({ hasText: "List Items" }).click()
  await check("GetList")
  assert.equal(await elements.locator("button[aria-description='Updated by']").count(), 3)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator(".card.command.compact").first().dispatchEvent("click")
  await check("AddItem")
  await page.locator(".card.event").first().dispatchEvent("click")
  assert.equal(await service.count(), 0)
})

test("guide controls underline the shortcut once and still toggle independently", async (t) => {
  const page = await open(t, 1440, 900)
  for (const name of ["Legend", "Shortcuts"]) {
    const button = page.getByRole("button", { name, exact: true })
    const key = await button.getAttribute("aria-keyshortcuts")
    assert.equal(key, name[0])
    assert.equal(await button.locator("kbd").count(), 0)
    assert.equal(await button.locator(".mnemonic").evaluate(el => getComputedStyle(el, "::first-letter").textDecorationLine), "underline")
    await page.keyboard.press(key.toLowerCase())
    assert.equal(await button.getAttribute("aria-expanded"), "true")
  }
  assert.equal(await page.locator(".reference-controls [aria-expanded=true]").count(), 2)
})

test("canvas notes open their owner in Fit and detail", async (t) => {
  for (const [hash, key] of [["", null], ["#c0", "Enter"], ["#c0", "Space"]]) {
    const page = await open(t, 1440, 900, hash)
    const note = page.locator('.sticky[aria-label*="Names are unique per user"]')
    if (key) {
      assert.equal(await note.evaluate((el) => el.tabIndex), 0)
      await note.press(key)
    } else await note.click()
    assert.equal(new URL(page.url()).hash, "#c0/event/ListCreated")
    assert.match(await page.locator(".detail").innerText(), /Names are unique per user/)
  }
})

test("specifications trace the local card and distinguish a screen from its command", async (t) => {
  const page = await open(t, 1440, 900, "#c9")
  await page.locator(".hcard.command").first().hover()
  assert.equal(await page.locator(".card.command.compact.lit").count(), 1)
  assert.equal(await page.locator(".card.automation.lit").count(), 0)
  await page.mouse.move(40, 18)
  assert.equal(await page.locator(".card.lit").count(), 0)
  assert.equal(new URL(page.url()).hash, "#c9")
  const screen = await open(t, 1440, 900, "#c0/ui/CreateList")
  assert.equal(await screen.locator(".hcard.command.mark").count(), 0)
})

test("N and Shift+N step through individual notes in model order and wrap", async (t) => {
  const model = JSON.parse(readFileSync("test/todo-app.json", "utf8"))
  const question = "Can a list have two owners?"
  model.slices[0].comments = [
    { kind: "question", description: question },
    { kind: "question", description: "Can ownership change?" },
  ]
  const feed = {
    name: "Todo",
    description: "A shared shopping list",
    model,
    chapters: [{ name: "ListManagement", comments: [{ kind: "info", description: "Chapter context" }] }],
    warnings: [{ element: "Lists", message: "Lists: Missing stream description." }],
  }
  const html = join(dir, "notes.html")
  writeFileSync(html, exportHtml("viewer/dist", JSON.stringify(feed)))
  const page = await open(t, 1152, 720, "", html)
  assert.equal(await page.locator(".crumbs .badge").count(), 0)
  assert.equal(await page.locator(".nav .slice .question").count(), 1)
  const compact = page.locator(".world .sticky .badge.question").first()
  assert.equal((await compact.boundingBox()).width, 2 * MARK_R)
  const step = async (key, hash, text) => {
    await page.keyboard.press(key)
    assert.equal(new URL(page.url()).hash, hash)
    assert.equal(await page.locator(".annotation:focus").innerText(), text)
  }
  await step("n", "#ch0", "Chapter context")
  assert.equal(await page.getByRole("button", { name: /Notes & checks/ }).count(), 0)
  assert.equal((await page.locator(".nav .slice .question").boundingBox()).width, ICON_SIZE)
  await step("n", "#c0", question)
  await step("n", "#c0", "Can ownership change?")
  await step("n", "#c0/event/ListCreated", "Names are unique per user.")
  await step("n", "#ch0", "Chapter context")
  await step("Shift+n", "#c0/event/ListCreated", "Names are unique per user.")
  await step("Shift+n", "#c0", "Can ownership change?")
  await step("Shift+n", "#c0", question)
  await page.keyboard.press("w")
  assert.equal(new URL(page.url()).hash, "#model")
  assert.match(await page.locator(".detail").innerText(), /Missing stream description/)
  assert.equal(await page.locator(".annotation").count(), 0)
  await page.getByRole("button", { name: "Todo", exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole("button", { name: "Chapters", exact: true }).click()
  await step("Shift+n", "#c0/event/ListCreated", "Names are unique per user.")
  assert.equal(await page.locator(".nav").isVisible(), false)
  await page.keyboard.press("s")
  assert.match(await page.locator("#shortcuts").innerText(), /Next\/previous note/)
})

test("stepping from a canvas note keeps each note visible below the sticky header", async (t) => {
  const model = JSON.parse(readFileSync("test/todo-app.json", "utf8"))
  const notes = Array.from({ length: 12 }, (_, i) => ({ kind: "info", description: `List rule ${i + 1}.` }))
  for (const event of model.slices.flatMap((slice) => slice.events)) {
    if (event.title === "ListCreated") event.comments = notes
  }
  const html = join(dir, "many-notes.html")
  writeFileSync(html, exportHtml("viewer/dist", JSON.stringify({ name: "Todo", model })))
  const page = await open(t, 1440, 900, "#c0", html)
  await page.locator('.sticky[aria-label*="List rule 2."]').click({ timeout: 3000 })
  const active = page.locator(".annotation:focus")
  assert.equal(await active.innerText(), "List rule 2.")
  await page.setViewportSize({ width: 390, height: 667 })
  await page.emulateMedia({ colorScheme: "light" })
  for (const [key, sequence] of [["n", notes.slice(2)], ["Shift+n", notes.slice(0, -1).reverse()]]) {
    for (const note of sequence) {
      await page.keyboard.press(key)
      assert.equal(await active.innerText(), note.description)
      const rect = await active.boundingBox()
      const header = await page.locator(".detail header").boundingBox()
      assert.ok(rect.y >= header.y + header.height && rect.y + rect.height <= 667, note.description)
    }
  }
})

test("Legend starts closed and remembers the reader's choice", async (t) => {
  const page = await open(t, 1152, 720, "")
  const toggle = page.getByRole("button", { name: /Legend/ })
  const legend = page.getByRole("region", { name: "Legend" })
  assert.equal(await toggle.getAttribute("aria-expanded"), "false")
  await page.keyboard.press("l")
  await legend.waitFor()
  await page.reload()
  await legend.waitFor()
  await toggle.click()
  await page.reload()
  assert.equal(await toggle.getAttribute("aria-expanded"), "false")
})

test("reversing direction keeps fields on screen and Fit returns to the chosen slice", async (t) => {
  const page = await open(t, 1440, 900)
  const add = page.locator('.world .command[aria-label*="Add Item"]').first()
  const fields = add.locator(".field")
  assert.deepEqual(await fields.allTextContents(), ["userId", "listId", "itemId", "text"])
  await add.evaluate((el) => {
    window.lostFields = false
    new MutationObserver(() => {
      if (!el.querySelector(".field")) window.lostFields = true
    }).observe(el, { childList: true, subtree: true })
  })
  await page.keyboard.press("ArrowRight")
  await page.waitForSelector(".world.travelling")
  await page.keyboard.press("ArrowLeft")
  await page.waitForSelector(".world:not(.travelling)")
  assert.equal(await page.evaluate(() => window.lostFields), false)
  await page.keyboard.press("f")
  await fields.first().waitFor({ state: "detached" })
  await page.waitForSelector(".world:not(.travelling)")
  await page.keyboard.press("ArrowRight")
  assert.equal(await fields.count(), 0)
  await page.keyboard.press("f")
  await fields.first().waitFor()
  await page.waitForSelector(".world:not(.travelling)")
  assert.ok(page.url().endsWith("#c2"))
})

test("on a phone the selected command has a full title and readable fields in the inspector", async (t) => {
  const page = await open(t, 390, 844)
  await page.emulateMedia({ reducedMotion: "reduce" })
  const command = page.locator('.world .command[aria-label*="Create List"]').first()
  await command.dispatchEvent("click")
  const title = command.locator(".title")
  assert.equal((await title.textContent()).replaceAll(/\s/g, ""), "CreateList")
  const rect = await title.boundingBox()
  const canvas = await page.locator(".canvas").boundingBox()
  assert.ok(rect.x >= canvas.x && rect.x + rect.width <= canvas.x + canvas.width)
  assert.ok(rect.y >= canvas.y && rect.y + rect.height <= canvas.y + canvas.height)
  const fields = await page.locator(".detail td.name").allTextContents()
  assert.ok(fields.includes("name") && fields.includes("userId"))
})

test("a pan follows the pointer across the sidebar and ends without selecting a card", async (t) => {
  const page = await open(t, 1440, 900, "#c0")
  const card = page.locator(".card.command").first()
  const start = await card.boundingBox()
  const x = Math.round(start.x + 20)
  const y = Math.round(start.y + 20)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(180, y, { steps: 5 })
  assert.equal(await page.locator(".canvas.dragging").count(), 1)
  await page.mouse.move(x + 42, y)
  await page.mouse.up()
  assert.equal(await page.locator(".canvas.dragging").count(), 0)
  assert.ok(Math.abs((await card.boundingBox()).x - start.x - 42) < 1)
  assert.equal(new URL(page.url()).hash, "#c0")
  await card.click()
  assert.equal(new URL(page.url()).hash, "#c0/command/CreateList")
})

test("leaving a keyboard-focused sidebar row restores its preview", async (t) => {
  const page = await open(t, 1440, 900, "#c0")
  for (const [selector, preview] of [
    [".nav .slice", ".slice-head.hover"],
    [".detail .connection", ".card.lit"],
  ]) {
    const row = page.locator(selector).nth(1)
    await page.keyboard.press("Tab")
    await row.focus()
    assert.equal(await page.locator(preview).count(), 1)
    await row.hover()
    await page.mouse.move(40, 18)
    assert.equal(await row.evaluate((el) => el.matches(":focus-visible")), true)
    assert.equal(await page.locator(preview).count(), 1)
    await row.blur()
    assert.equal(await page.locator(preview).count(), 0)
  }
})

test("arrow tips meet the visible card outline from Fit through maximum zoom", async (t) => {
  const check = async (page) => {
    const gaps = await page.locator(".world").evaluate((world) => {
      const matrix = world.getScreenCTM()
      const end = (path) => path.getPointAtLength(path.getTotalLength()).matrixTransform(matrix)
      const targets = Array.from(world.querySelectorAll(".edge-target"), end)
      const cards = Array.from(world.querySelectorAll(".card .shape"), (shape) => {
        const r = shape.getBoundingClientRect()
        const style = getComputedStyle(shape)
        const scale = style.vectorEffect === "non-scaling-stroke" ? 1 : matrix.a
        return {
          border: parseFloat(style.strokeWidth) * scale,
          distance: ({ x, y }) => Math.max(r.left - x, x - r.right, r.top - y, y - r.bottom),
        }
      })
      return Array.from(world.querySelectorAll(".edge"), (path, i) => {
        // Full pointer paths identify the intended card even if the visible arrow stops short.
        const card = cards.find((c) => Math.abs(c.distance(targets[i])) < 0.01)
        const id = getComputedStyle(path).markerEnd.match(/#([\w-]+)/)[1]
        const marker = document.getElementById(id)
        const width = marker.viewBox.baseVal.width
        const overhang = marker.markerWidth.baseVal.value * (1 - marker.refX.baseVal.value / width)
        return card.distance(end(path)) - overhang * matrix.a - card.border / 2
      })
    })
    assert.ok(gaps.length)
    for (const [i, gap] of gaps.entries()) assert.ok(Math.abs(gap) < 0.01, `Arrow ${i} gap ${gap}px`)
  }

  const page = await open(t, 1440, 900, "")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await check(page)
  await page.keyboard.press("0")
  await check(page)
  await page.keyboard.press("Tab")
  const command = page.locator('.card.command[aria-label="command Complete List"]')
  await command.focus()
  await check(page)
  await command.press("Enter")
  await command.blur()
  await check(page)
  for (let i = 0; i < 5; i++) await page.keyboard.press("+")
  await check(page)

  const phone = await open(t, 390, 844, "", chess)
  await phone.keyboard.press("Tab")
  await phone.locator(".card.automation").first().focus()
  await check(phone)
})

test("trace one arrow with a pointer or keyboard without opening the inspector", async (t) => {
  const page = await open(t, 1600, 1000, "")
  const card = page.locator('.card.event[aria-label*="Item Completed"]').first()
  await card.waitFor()
  const bounds = await card.boundingBox()
  await page.mouse.move(bounds.x - 5, bounds.y)
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, { steps: 4 })
  const lit = page.locator(".edge.lit")
  assert.equal(await lit.count(), 4)
  const tracks = await lit.evaluateAll((paths) =>
    paths
      .map((p) => p.getBoundingClientRect())
      .sort((a, b) => b.bottom - a.bottom)
      .map((r) => ({ x: r.left + r.width / 2, y: r.bottom })),
  )
  const [trigger, update] = tracks
  const status = page
    .getByRole("status")
    .filter({ hasText: "Item Completed triggers List Completer" })
  // Crossing a line in passing should not briefly isolate it.
  await page.mouse.move(trigger.x, trigger.y)
  await page.mouse.move(trigger.x, trigger.y + 60)
  await page.waitForTimeout(200)
  assert.equal(await lit.count(), 0)
  await page.mouse.move(trigger.x, trigger.y)
  await status.waitFor({ timeout: 2000 })
  assert.equal(await lit.count(), 1)
  assert.equal(await page.locator(".card.lit").count(), 2)
  await page.mouse.move(trigger.x + 10, trigger.y)
  assert.equal(await page.locator(".slice-outline.hover").count(), 0)
  await page.mouse.move(update.x, update.y)
  await page
    .getByText("Item Completed updates Item Search", { exact: true })
    .waitFor({ timeout: 2000 })
  await page.mouse.move(1, 1)
  assert.equal(await lit.count(), 0)
  await page.keyboard.press("Tab")
  await card.focus()
  assert.equal(await lit.count(), 4)
  await page.keyboard.press("ArrowUp")
  await status.waitFor({ timeout: 2000 })
  assert.equal(await lit.count(), 1)
  await page.keyboard.press("ArrowDown")
  assert.equal(await lit.count(), 1)
  assert.equal(await status.count(), 0)
  await page.keyboard.press("Tab")
  assert.equal(await page.locator(".detail").count(), 0)
  assert.equal(new URL(page.url()).hash, "")
})

test("Fit grows the event only enough to trace both side exits clear of its corners", async (t) => {
  const page = await open(t, 390, 844, "")
  const card = page.locator('.card.event[aria-label="event Item Deleted"]')
  await page.keyboard.press("Tab")
  await card.focus()
  await page.mouse.move(1, 1)
  const { gap, inset, height, exits } = await card.evaluate((card) => {
    const shape = card.querySelector(".shape")
    const box = shape.getBoundingClientRect()
    const style = getComputedStyle(shape)
    const gap = parseFloat(style.getPropertyValue("--route-target"))
    const inset = parseFloat(style.rx) * shape.getScreenCTM().a + parseFloat(style.strokeWidth) / 2
    const exits = Array.from(document.querySelectorAll(".edge-target"), (path) =>
      path.getPointAtLength(0).matrixTransform(path.getScreenCTM()),
    ).filter(p => Math.abs(p.x - box.right) < 0.01 && p.y > box.top && p.y < box.bottom)
      .map(p => ({x: p.x, y: p.y})).sort((a,b) => a.y-b.y)
    return { gap, inset, height: box.height, exits }
  })
  assert.equal(exits.length, 2)
  assert.ok(Math.abs(exits[1].y - exits[0].y - gap) < 0.01)
  assert.ok(Math.abs(height - (gap + 2 * inset)) < 0.01)
  for (const [i, target] of ["List Items", "Item Search"].entries()) {
    await page.mouse.move(exits[i].x + gap, exits[i].y + gap / 4)
    await page.getByText("Item Deleted updates " + target, { exact: true }).waitFor({ timeout: 2000 })
  }
})

test("parallel arrows in Fit respond to the line under the pointer", async (t) => {
  const page = await open(t, 600, 840, "")
  const item = page.locator('.card.event[aria-label*="Item Added"]').first()
  const box = await item.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 })
  const tracks = await page.locator(".world .edge.lit").evaluateAll((edges) =>
    edges
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0)
      .sort((a, b) => a.bottom - b.bottom)
      .map((r) => ({ x: r.left + r.width / 2, y: r.bottom })),
  )
  assert.equal(tracks.length, 3)
  const spacing = await page.evaluate(() =>
    Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--route-target")),
  )
  assert.ok(Math.abs(tracks[1].y - tracks[0].y - spacing) < 0.01)
  for (const [i, target] of ["Todo List", "List Items", "Item Search"].entries()) {
    for (const offset of [0, spacing / 4]) {
      await page.mouse.move(tracks[i].x, tracks[i].y + offset)
      await page.waitForSelector(".preview", { timeout: 2000 })
      assert.equal(await page.locator(".preview").innerText(), "Item Added updates " + target)
    }
  }
})

test("specification fields start on separate lines at a common left edge", async (t) => {
  for (const [width, height] of [[1152, 720], [390, 844]]) {
    const page = await open(t, width, height, "#c8")
    const fields = page.locator(".hspec .hline .k")
    await fields.first().waitFor()
    const rows = await fields.evaluateAll((keys) => keys.map((key) => key.getBoundingClientRect()))
    assert.ok(rows.length > 1)
    for (const [i, row] of rows.entries()) {
      assert.ok(Math.abs(row.left - rows[0].left) < 1)
      if (i > 0) assert.ok(row.top >= rows[i - 1].bottom)
    }
  }
})

test("the inspector wraps a query at its arguments without splitting field names or types", async (t) => {
  const cart = join(dir, "cart.html")
  const feed = toFeed(await load(join(process.cwd(), "examples/cart")))
  writeFileSync(cart, exportHtml("viewer/dist", JSON.stringify(feed)))
  const page = await open(t, 1152, 720, "#c4", cart)
  assert.deepEqual(await page.locator(".detail .connection .named").allTextContents(), [
    "Price Changed", "Carts with Products", "Archive Item Scheduler", "Archive Item", "Item Archived",
  ])
  const firstLines = (cells) =>
    cells.evaluateAll((els) =>
      els.map((el) => {
        const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        let text = nodes.nextNode()
        while (text && !text.length) text = nodes.nextNode()
        const range = document.createRange()
        range.selectNodeContents(text)
        while (range.endOffset && range.getClientRects().length > 1) {
          range.setEnd(text, range.endOffset - 1)
        }
        return range.toString().replaceAll("\u00a0", " ")
      }),
    )
  assert.deepEqual(await firstLines(page.locator(".detail dd")), [
    "← CartsWithProducts",
    "← CartsWithProducts",
  ])
  await page.locator(".connection:has(.command)").click()
  assert.deepEqual(await firstLines(page.locator(".detail td.name, .detail td.type")), [
    "aggregateId",
    "uuid",
    "productId",
    "uuid",
  ])
})

test("navigation keeps chapter numbers at every zoom and adds slice IDs in overview", async (t) => {
  const page = await open(t, 1152, 720, "", chess)
  await page.emulateMedia({ reducedMotion: "reduce" })
  const chapters = page.locator(".chapters .chapter .index")
  const slices = page.locator(".chapters .slice .index")
  const numbers = await chapters.allTextContents()
  assert.deepEqual(numbers, ["1", "2", "3", "4", "5"])
  assert.equal(await slices.first().innerText(), "1A")
  await page.keyboard.press("0")
  await page.locator('.world[data-level="detail"]').waitFor()
  assert.deepEqual(await chapters.allTextContents(), numbers)
  assert.equal(await slices.count(), 0)
})

test("Fit keeps identifiers over the cards and clear of the slice notes", async (t) => {
  const page = await open(t, 1152, 720, "", chess)
  const heading = page.locator('.slice-head[aria-label$="Pending Draw Offer"]')
  assert.deepEqual(await heading.locator("tspan").allTextContents(), ["3B"])
  const id = await heading.locator("tspan").boundingBox()
  const card = await page.locator('.card.readModel[aria-label*="Pending Draw Offer"]').first().boundingBox()
  const note = await page.locator('.sticky[aria-label*="Pending Draw Offer"]').first().boundingBox()
  assert.ok(Math.abs(id.x + id.width / 2 - card.x - card.width / 2) < 1)
  assert.ok(id.x + id.width < note.x)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await heading.press("Enter")
  await page.keyboard.press("f")
  const narrow = page.locator('.slice-head[aria-label$="Rule Illegal Move"]')
  assert.deepEqual(await narrow.locator("tspan").allTextContents(), ["4A"])
  const label = await narrow.locator("tspan").boundingBox()
  const badge = await page.locator('.sticky[aria-label*="Rule Illegal Move"]').first().boundingBox()
  assert.ok(label.x + label.width < badge.x)
})

test("focused slice names center across the outline when notes sit below the heading", async (t) => {
  for (const [width, height] of [[1152, 720], [390, 844]]) {
    const page = await open(t, width, height, "#c9", chess)
    const heading = page.locator(".slice-head.selected")
    const frame = await heading.locator("path").first().boundingBox()
    const title = await heading.locator("text").first().boundingBox()
    const left = title.x - frame.x
    const right = frame.x + frame.width - title.x - title.width
    assert.ok(Math.abs(left - right) < 1, `left ${left}, right ${right}`)
    assert.ok(title.y > frame.y && title.y + title.height < frame.y + frame.height)
    assert.equal((await heading.locator("tspan").allTextContents()).join(" "), "Pending Draw Offer")
  }
})

test("slice focus reclaims unused lane space and Fit always restores the full board", async (t) => {
  const page = await open(t, 1440, 900, "#c9", chess)
  await page.emulateMedia({ reducedMotion: "reduce" })
  const geometry = () =>
    page.locator(".world").evaluate((world) => ({
      lanes: Array.from(world.querySelectorAll(".lane"), (el) => el.getBBox().height),
      routes: Array.from(world.querySelectorAll(".edge"), (el) => el.getAttribute("d")),
      camera: getComputedStyle(world).transform,
    }))
  const focus = await geometry()
  const cards = page.locator(".world .card")
  const canvas = await page.locator(".canvas").boundingBox()
  const pending = page.locator('.card.readModel[aria-label*="Pending Draw Offer"]').first()
  const offer = page.locator('.card.command[aria-label*="Offer Draw"]').first()
  const accept = page.locator('.card.command[aria-label*="Accept Draw"]').first()
  for (const card of [offer, pending, accept]) {
    const rect = await card.boundingBox()
    assert.ok(rect.x >= canvas.x && rect.x + rect.width <= canvas.x + canvas.width)
    assert.ok((await card.locator(".field").count()) > 0)
  }
  await page.keyboard.press("f")
  const fit = await geometry()
  assert.ok(focus.lanes.some((h, i) => h < fit.lanes[i]))
  const clipped = await cards.evaluateAll((els, box) =>
    els.filter((el) => {
      const r = el.getBoundingClientRect()
      return r.left < box.x || r.right > box.x + box.width ||
        r.top < box.y || r.bottom > box.y + box.height
    }).map((el) => el.getAttribute("aria-label")), canvas)
  assert.deepEqual(clipped, [])
  await page.keyboard.press("ArrowRight")
  assert.deepEqual(await geometry(), fit)
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("f")
  assert.deepEqual(await geometry(), focus)
})

test("Fit and manual zoom show fields and role icons together", async (t) => {
  const page = await open(t, 2560, 1440, "")
  await page.emulateMedia({ reducedMotion: "reduce" })
  const card = page.locator(".card.command").first()
  const check = async (visible) => {
    assert.equal(await card.locator(".title").isVisible(), true)
    assert.equal(await card.locator(".icon").first().isVisible(), visible)
    assert.equal(await card.locator(".field").first().isVisible(), visible)
  }
  await check(true)
  await page.keyboard.press("0")
  await page.keyboard.press("-")
  await page.keyboard.press("-")
  await check(true)
  await page.keyboard.press("-")
  await check(false)
  await page.keyboard.press("=")
  await check(true)
})

test("wheel zoom from Fit keeps the event under the pointer as names appear", async (t) => {
  const page = await open(t, 600, 840, "")
  const card = page.locator(".world .card.event").first()
  const box = await card.boundingBox()
  const clientX = Math.round(box.x + box.width / 2)
  const clientY = Math.round(box.y + box.height / 2)
  for (let step = 0; step < 5; step++) {
    await page.locator(".canvas").dispatchEvent("wheel", { ctrlKey: true, clientX, clientY, deltaY: -20 })
    const rect = await card.boundingBox()
    assert.ok(Math.abs(rect.y + rect.height / 2 - clientY) < 2)
  }
  assert.equal(await page.locator(".world").getAttribute("data-level"), "names")
})
