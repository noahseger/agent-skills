import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { pathToFileURL } from "node:url"
import { chromium } from "playwright-core"
import { exportHtml } from "../../src/export.ts"

const dir = mkdtempSync(join(tmpdir(), "em-viewer-"))
const file = join(dir, "todo.html")
let browser
before(async () => {
  const model = JSON.parse(readFileSync("test/todo-app.json", "utf8"))
  writeFileSync(file, exportHtml("viewer/dist", JSON.stringify({ name: "Todo", model })))
  browser = await chromium.launch({ channel: "chrome" })
})
after(async () => {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
})

async function open(t, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    offline: true,
    colorScheme: "dark",
  })
  t.after(() => page.close())
  await page.goto(pathToFileURL(file).href + "#c1")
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
