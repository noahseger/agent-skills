/** A pointer can briefly inspect another row without losing the keyboard reader's place. */
export function rowPreview<T>(show: (value: T | null) => void) {
  let focused: T | null = null
  const hover = (value: T | null) => show(value ?? focused)
  const row = (value: T) => ({
    focus(event: FocusEvent) {
      if (event.currentTarget instanceof Element && event.currentTarget.matches(":focus-visible")) {
        focused = value
        show(value)
      }
    },
    blur() {
      focused = null
      show(null)
    },
    pointerenter: () => hover(value),
    pointerleave: () => hover(null),
  })
  return { row, hover }
}
