import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

const viewer = new URL("../viewer/src/", import.meta.url)

test("viewer colours and type sizes come from the shared theme", () => {
  for (const file of readdirSync(viewer)) {
    if (file === "tokens.css" || !/\.(vue|css)$/.test(file)) continue
    const source = readFileSync(new URL(file, viewer), "utf8")
    assert.doesNotMatch(source, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i, file)
    assert.doesNotMatch(source, /font(?:-size)?:[^;}]*\d(?:px|rem)\b/, file)
  }
})
