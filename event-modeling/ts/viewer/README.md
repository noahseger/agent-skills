# Viewer design principles

Help readers understand what happens, trace why it happens and spot missing cases.
Use the same visual language wherever a reader encounters the same concept.

Aim for a viewer people find beautiful and want to return to. Judge the whole
composition as well as the details. What gives the model a recognizable character
at first glance? Does it still feel inviting after following several connections?

| Reader's task | Design rule |
| --- | --- |
| Find my place | Keep chapter, slice and lane labels legible as the diagram changes detail. Zooming in should never shrink them. |
| Trace a relationship | Use arrowheads for direction and dashes for queries and polling. Highlight the path on hover and keyboard focus. Keep neighboring names and fields readable for comparison. |
| Recognize an element | Give each element type the same color roles in the diagram, legend and inspector. Pair color with names or symbols wherever space permits. |
| Compare examples | Keep Given, When and Then in reading order. Give values more contrast than field names and keep short values beside their labels. Indent longer values when they need a separate line. |
| Read in either theme | Follow the system appearance until the reader chooses a theme. Check contrast against the actual background, including muted and selected states. |

## Where to make a change

Define type sizes and color roles in [theme tokens](src/tokens.css). The [interface](src/style.css)
and [diagram](src/canvas.css) use those roles. For example, the legend and diagram
share the same arrow styles so a query stays recognizable in both places.

Cabin sets the interface and model names. Space Mono sets fields and identifiers.
The viewer serves the Latin webfonts locally and loads them before measuring the
diagram. Single-file exports embed the same fonts. Other scripts use system fallbacks.

In [specifications](src/Specs.vue), use proportional type for ordinary words and
monospace for field names, identifiers, numbers and notation. The viewer receives
formatted strings, so [`proseValue`](src/layout.ts) uses the field name and spelling
as cues. This choice affects presentation only.

The [text measurement code](src/measure.ts) reads the same font tokens that draw the
SVG. The [layout rules](src/layout.ts) decide what fits. When a table has more columns
than fit, measure the remaining count in the header font before allocating space to names.

## Selection and movement

Use a rule under each chapter title to show its extent. A slice selection outlines
the column. An element selection emphasizes the card and its immediate connections.
The inspector and canvas use the same card IDs so repeated names stay distinct.

At actual size the diagram shows field rows at the size specified in the type scale.
When zooming out, keep names at reading size while they fit, then use slice
identifiers for orientation. Selecting a slice explicitly asks for all its content.

Fit a slice in the space beside the pinned lane names. Keep full cards visible
while stepping between slices, even when a tall slice needs a smaller scale.
Only switch back to summaries when the reader zooms out past that framing or
chooses an overview such as Fit. Keep header sizing independent of card detail.

Frame an element with its immediate neighbors and the bends in their arrows.
Show them together when their full names fit. Otherwise prioritize the selected
card. The inspector keeps the field list available at its normal type size,
including on narrow screens where the diagram can only show names. Interpolate
the camera position and zoom together so the diagram measures labels at the scale
being displayed. Skip the transition when the reader prefers reduced motion.

## Text size and zoom

The viewer specifies type in CSS pixels. Canvas zoom changes the diagram. Browser
page zoom also enlarges the surrounding interface. Changing the browser's default
font size alone does not scale these fixed sizes.

When changing units, check the interface and diagram separately. Relative type sizes
can follow the reader's preferences in the interface. In the diagram, check that
measured widths, line heights and card bounds still agree with the rendered text.

## Visual checks

Run `npm run test:viewer` from the [package directory](..) with Chrome installed
to check the offline export, theme choices, keyboard navigation and phone layout.

Check the original example and a second affected model in both themes. Start in Fit,
zoom through names into detail and back, then follow a connection with the mouse
and keyboard. Check that the selected row stays visible and that the legend still
matches the drawing. Try a narrow viewport, increased page zoom and a larger default
font size separately.

Focus a slice heading on the canvas and step both ways with the arrow keys.
Reverse direction before the move finishes. Each slice should land in the same
place as selecting it in the sidebar, with its cards visible. The inspector
should scroll to the top without fading out. Check that Tab still brings an
offscreen heading into view and that Back and Forward restore the framing.

For type comparisons, show the same model at the same zoom before revealing the
font names. Look at the full canvas as well as a dense example. Record what people
enjoy about each version alongside any reading or navigation difficulties.

Use [WCAG text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
and [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
as targets. Check ordinary text at 4.5:1 and essential graphical cues at 3:1.
The [style tests](../test/viewer-style.test.ts) and [layout tests](../test/layout.test.ts)
guard shared rules. Verify the rendered result in a browser too.
