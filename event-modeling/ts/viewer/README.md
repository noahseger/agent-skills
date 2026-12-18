# Viewer design principles

Help readers understand what happens, trace why it happens and spot missing cases.
Use the same visual language wherever a reader encounters the same concept.

Aim for a viewer people find beautiful and want to return to. Judge the whole
composition as well as the details. What gives the model a recognizable character
at first glance? Does it still feel inviting after following several connections?

| Reader's task | Design rule |
| --- | --- |
| Find my place | Keep chapter, slice and lane labels legible as the diagram changes detail. Zooming in should never shrink them. |
| Find open decisions | Step through individual notes in model order with `N` and `Shift+N`. Open the same full text from the canvas and keyboard. A badge combining notes on several cards opens their shared slice. Keep questions distinct from validation warnings in both shape and color. Reserve the breadcrumb for location. |
| Trace a relationship | Use arrowheads for direction and dashes for queries and polling. Highlight the path on hover and keyboard focus. Keep both endpoints in color and quiet the surrounding cards without hiding their fields. |
| Recognize an element | Give each element type the same color roles in the diagram, legend and inspector. Pair flat color with filled symbols. Reserve violet for interaction. Keep the same light card colors from Fit to field detail on a dark canvas. |
| Scan related elements | Show inputs before the step that uses them and results afterward. Start with the trigger before queried views. Include direct inputs from other slices once and stop there. Keep relationship descriptions available to assistive technology. |
| Locate a service | Keep service names off canvas cards. Show the Service pill and full method last in Elements for the slice and its command or view. Resolve references at the declaration. Reserve chevrons for links. |
| Recognize a shortcut | Underline the initial when it is the shortcut. Keep keycaps inside the guide, where readers compare key combinations. |
| Compare examples | Keep Given, When and Then in reading order. Start each field on a new line at the same left edge so readers can scan down the names. Give values more contrast than field names and keep short values beside their labels. Indent longer values when they need a separate line. |
| Read in either theme | Follow the system appearance until the reader chooses a theme. Check contrast against the actual background, including muted and selected states. |

## Where to make a change

Define type sizes and color roles in [theme tokens](src/tokens.css). The [interface](src/style.css)
and [diagram](src/canvas.css) use those roles. For example, the legend and diagram
share the same arrow styles so a query stays recognizable in both places.

Use the standard icon box for panel markers. Match the visible circle of the
event icon. On the canvas, compact markers leave room for slice identifiers.
Use the same glyphs at both sizes. Match the legend to the undimmed cards.

In dark mode, dark text on light cards separates the model from the workspace.
Use the darker interaction color for controls inside those cards and the lighter
one for routes on the canvas. Keep neighboring cards and the inspector subdued
so the active path stands out. In light mode, strengthen the tints of tiny cards
to keep them visible on the pale canvas.

Cabin sets the interface and model names. Space Mono sets fields and identifiers.
The viewer serves the Latin webfonts locally and loads them before measuring the
diagram. Single-file exports embed the same fonts. Other scripts use system fallbacks.

In [specifications](src/Specs.vue), use proportional type for ordinary words and
monospace for field names, identifiers, numbers and notation. The viewer receives
formatted strings, so [`proseValue`](src/layout.ts) uses the field name and spelling
as cues. This choice affects presentation only.

In both inspector views, keep a mapping operator with its source. Prefer breaks
before an argument list or a property so readers can recognize the view name
and copy the identifier intact.

The [text measurement code](src/measure.ts) reads the same font tokens that draw the
SVG. The [layout rules](src/layout.ts) decide what fits. When a table has more columns
than fit, measure the remaining count in the header font before allocating space to names.

## Selection and movement

Keep chapter numbers visible in navigation at every zoom so readers can refer
to the same chapter from any view. Add slice IDs when the canvas uses them.
Give slice names the full navigation area on the first visit. Remember whether
the reader leaves Legend open, including across viewport changes.

Use a rule under each chapter title to show its extent. A slice selection outlines
the column. Center a full slice name in the space between the outline and any
badges on that heading. Notes below the heading leave its full width available.
In Fit, keep short identifiers over their cards so readers can follow each column.
An element selection emphasizes the card and its immediate connections.
The inspector and canvas use the same card IDs so repeated names stay distinct.

At actual size the diagram shows field rows at the size specified in the type scale.
When zooming out, keep names at reading size while they fit, then use slice
identifiers for orientation. Selecting a slice explicitly asks for all its content.

Apply the same routing rules to events in streams and in external systems.
For a clear path to another slice, leave from the side facing the destination.
Within a slice, take the left margin upward so a call can come down the right.
Turn the nearest route upward first. Keep the same exits through zoom changes.
Drop below other events, notes or competing paths when a side exit would
obscure them. When fields disappear, shorten the drop to clear the visible cards.

Size each edge for its connections. Leave clearance at both corners and one
line spacing between neighboring connections. Count the two sides separately.
Use the taller requirement or the content height, whichever is greater.
In Fit, include the focus outline in the clearance and grow around the card's
center so tracing one connection never moves another.

Fit keeps the whole model visible. When width limits the zoom, spend spare
height on lane names and separating horizontal return paths. Aim for one
pointer target (`--route-target`) between route centers. Reduce the extra
spacing proportionally when height is tight. Preserve card centers, columns and
track order within each lane. Vertical runs still share the available width at each card.
Stepping between slices in Fit keeps that overview until the reader presses
F again. Zooming in removes the extra space around the pointer's anchor.

When focusing a slice, reclaim empty space below visible cards and notes while
preserving room for the arrows crossing each lane. Allow a neighboring card on
each side when that still makes the slice larger. Restore space as offscreen
cards approach. Keep full cards visible while stepping between slices, even
when a tall slice needs a smaller scale.
Only switch back to summaries when the reader zooms out past that framing or
chooses an overview such as Fit. Keep header sizing independent of card detail.

Keep previews temporary. Leaving a row restores the keyboard reader's place.
Match examples to cards by type and name. Prefer the occurrence in the example's
slice so a repeated command lights up beside its processor. A drag that crosses
the canvas edge should keep moving the diagram until release without opening a card.

Meet the outside of the receiving card's outline with the point of the arrow.
Keep the full triangle visible on solid and dashed routes, including when focus
thickens the outline. At Fit, account for the outline staying at screen size.
Keep the pointer target connected all the way to the card.

A visible line takes priority over nearby arrows’ invisible pointer targets.
Limit each target to the spacing between routes at the current zoom so readers
can trace either line of a parallel pair.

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
