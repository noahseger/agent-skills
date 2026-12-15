import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"
import { compileStyle } from "vue/compiler-sfc"

const viewer = new URL("../viewer/src/", import.meta.url)

test("viewer colours and type sizes come from the shared theme", () => {
  for (const file of readdirSync(viewer)) {
    if (file === "tokens.css" || !/\.(vue|css)$/.test(file)) continue
    const source = readFileSync(new URL(file, viewer), "utf8")
    assert.doesNotMatch(source, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i, file)
    assert.doesNotMatch(source, /font(?:-size)?:[^;}]*\d(?:px|rem)\b/, file)
  }
})

test("controls, navigation and cards share one corner radius", () => {
  for (const [filename, selectors] of [
    ["style.css", [".control", ".chapters button", ".theme", ".hcard"]],
    ["canvas.css", [".shape"]],
  ] as const) {
    const source = readFileSync(new URL(filename, viewer), "utf8")
    const { rawResult } = compileStyle({ source, filename, id: "viewer" })
    assert.ok(rawResult)
    const radii = new Map<string, string>()
    rawResult.root.walkRules((rule) => {
      rule.walkDecls(/^(border-radius|rx)$/, ({ value }) => {
        for (const selector of rule.selectors) radii.set(selector, value)
      })
    })
    for (const selector of selectors) assert.equal(radii.get(selector), "var(--radius)", selector)
  }
})

test("specification rows wrap the value before squeezing the field name", () => {
  const source = readFileSync(new URL("style.css", viewer), "utf8")
  const { rawResult } = compileStyle({ source, filename: "style.css", id: "viewer" })
  assert.ok(rawResult)
  const styles = new Map<string, string>()
  rawResult.root.walkRules(/^\.hline( \.v)?$/, (rule) => {
    rule.walkDecls((decl) => {
      styles.set(`${rule.selector} ${decl.prop}`, decl.value)
    })
  })
  assert.equal(styles.get(".hline display"), "flex")
  assert.equal(styles.get(".hline flex-wrap"), "wrap")
  assert.equal(styles.get(".hline .v flex"), "1 1 8ch", "leave room for a shortened UUID")
  assert.equal(
    styles.get(".hline .v max-width"),
    "max-content",
    "a single digit needs only its own width",
  )
  assert.equal(styles.get(".hline .v color"), "var(--ink)")
})

test("sidebar panels leave vertical spacing to the shared panel rule", () => {
  const source = readFileSync(new URL("style.css", viewer), "utf8")
  const { rawResult, errors } = compileStyle({ source, filename: "style.css", id: "viewer" })
  assert.deepEqual(errors, [])
  assert.ok(rawResult)
  const vertical = /^(padding|margin)(-top|-bottom|-block(-start|-end)?)?$/
  const panel = /\.(chapters|legend|keys|detail|detail header|panel)(:has\(.*\))?$/
  const insets: string[] = []
  rawResult.root.walkRules((rule) => {
    if (!rule.selectors.some((selector) => panel.test(selector))) return
    rule.walkDecls(vertical, (declaration) => {
      insets.push(`${rule.selector} { ${declaration.prop}: ${declaration.value} }`)
    })
  })
  assert.deepEqual(insets, [".panel { padding-block: var(--panel-inset) }"])
})

test("every stream uses the same translucent fill regardless of selection", () => {
  const source = readFileSync(new URL("canvas.css", viewer), "utf8")
  const { rawResult, errors } = compileStyle({ source, filename: "canvas.css", id: "viewer" })
  assert.deepEqual(errors, [])
  assert.ok(rawResult)
  const backgrounds: string[] = []
  rawResult.root.walkRules((rule) => {
    if (!rule.selectors.some((selector) => /\.lane(?![-\w])/.test(selector))) return
    rule.walkDecls(/^(fill|opacity|fill-opacity)$/, (decl) => {
      backgrounds.push(`${decl.prop}: ${decl.value}`)
    })
  })
  assert.deepEqual(backgrounds, [
    "fill: transparent",
    "fill: var(--panel)",
    "fill-opacity: var(--stream-tint)",
  ])
})

test("a focused slice uses the heading stroke or the selection outline, never both", () => {
  const source = readFileSync(new URL("canvas.css", viewer), "utf8")
  const { rawResult, errors } = compileStyle({ source, filename: "canvas.css", id: "viewer" })
  assert.deepEqual(errors, [])
  assert.ok(rawResult)
  const strokes: string[] = []
  rawResult.root.walkRules((rule) => {
    rule.walkDecls("stroke", () => {
      strokes.push(...rule.selectors.filter((s) => s.includes(".slice-head:focus-visible")))
    })
  })
  assert.deepEqual(strokes.sort(), [
    ".world .slice-head:focus-visible + .slice-outline.selected",
    ".world .slice-head:focus-visible:not(.selected) path",
  ])
})

test("zoom and focus keep labels, card contents and overview connections legible", () => {
  const source = readFileSync(new URL("canvas.css", viewer), "utf8")
  const { rawResult } = compileStyle({ source, filename: "canvas.css", id: "viewer" })
  assert.ok(rawResult)
  const faded: string[] = []
  rawResult.root.walkRules((rule) => {
    rule.walkDecls("opacity", () => {
      if (rule.selectors.some((s) => /\.lane-name|\.card\.dim|\.subtitle|overview/.test(s))) {
        faded.push(rule.selector)
      }
    })
  })
  assert.deepEqual(faded, [])
})
