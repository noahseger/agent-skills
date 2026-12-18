# Viewer design system

Start every UI change by finding the shared component, token or layout rule that owns the behavior. Extend it for all equivalent cases. A difference needs a reason the reader can perceive, such as clearing an obstacle or distinguishing two actions.

Follow the [design principles and visual checks](README.md). Use [theme tokens](src/tokens.css) for presentation and [layout rules](src/layout.ts) for geometry. Cover shared behavior with a regression test in the [viewer tests](../test/).
