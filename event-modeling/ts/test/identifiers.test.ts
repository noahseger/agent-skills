import assert from "node:assert/strict"
import { test } from "node:test"
import { identifiers } from "../viewer/src/identifiers.ts"

test("slice lettering restarts by chapter and stays unambiguous without headings", () => {
  const chapters = ["Lists", "Items", "", ""].map((title) => ({ title }))
  const columns = [0, 0, 1, 1, 2, 3].map((chapter) => ({ chapter }))
  assert.deepEqual(identifiers({ chapters, columns }), {
    chapters: ["1", "2", "", ""],
    slices: ["1A", "1B", "2A", "2B", "A", "B"],
  })
})

test("slice letters roll over after Z without shortening two-digit chapter numbers", () => {
  const chapters = Array.from({ length: 10 }, (_, i) => ({ title: String(i) }))
  const columns = Array.from({ length: 28 }, () => ({ chapter: 9 }))
  const ids = identifiers({ chapters, columns })
  assert.equal(ids.chapters.at(-1), "10")
  assert.deepEqual(ids.slices.slice(-3), ["10Z", "10AA", "10AB"])
})
