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

test("notes stay with their subjects and navigation reaches checks with no slice", async (t) => {
  const model = JSON.parse(readFileSync("test/todo-app.json", "utf8"))
  const question = "Can a list have two owners?"
  model.slices[0].comments = [{ kind: "question", description: question }]
  const feed = {
    name: "Todo",
    description: "A shared shopping list",
    model,
    warnings: [{ element: "Lists", message: "Lists: Missing stream description." }],
  }
  const html = join(dir, "notes.html")
  writeFileSync(html, exportHtml("viewer/dist", JSON.stringify(feed)))
  const page = await open(t, 1152, 720, "", html)
  assert.equal(await page.locator(".crumbs .badge").count(), 0)
  assert.equal(await page.locator(".nav .slice .question").count(), 1)
  const notes = page.getByRole("button", { name: /Notes & checks/ })
  assert.equal(await notes.locator(".warning").count(), 1)
  assert.equal(await notes.locator(".question").count(), 0)
  await notes.press("Enter")
  assert.equal(new URL(page.url()).hash, "#model")
  assert.match(await page.locator(".detail").innerText(), /Missing stream description/)
  assert.ok((await page.locator(".detail").innerText()).includes(question))
  await page.getByRole("button", { name: "Todo", exact: true }).click()
  assert.equal(new URL(page.url()).hash, "")
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole("button", { name: "Chapters", exact: true }).click()
  await notes.click()
  assert.equal(new URL(page.url()).hash, "#model")
  assert.equal(await page.locator(".nav").isVisible(), false)
  assert.ok((await page.locator(".detail").innerText()).includes(question))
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
  assert.ok(fields.includes("listId") && fields.includes("userId"))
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
