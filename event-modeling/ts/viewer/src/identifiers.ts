import type { Chapter, Column } from "./layout.ts"

function letters(n: number): string {
  const prefix = n > 26 ? letters(Math.floor((n - 1) / 26)) : ""
  return prefix + String.fromCharCode(65 + ((n - 1) % 26))
}

/** The canvas and navigation share the same labels. Unchaptered slices and
 * loose elements have no heading, so they share one unprefixed sequence. */
export function identifiers(layout: {
  chapters: Pick<Chapter, "title">[]
  columns: Pick<Column, "chapter">[]
}) {
  let named = 0
  const chapters = layout.chapters.map(({ title }) => (title ? String(++named) : ""))
  const counts = new Map<string, number>()
  const slices = layout.columns.map(({ chapter }) => {
    const prefix = chapters[chapter] ?? ""
    const number = (counts.get(prefix) ?? 0) + 1
    counts.set(prefix, number)
    return prefix + letters(number)
  })
  return { chapters, slices }
}
