// Where one writes first: the first match in page order would be the editor's «Negrita» button, which opens its tooltip.
const WRITABLE = ["[aria-invalid='true']", "[contenteditable='true']", "textarea", "input:not([aria-hidden='true'])", "[role='combobox']", "button"]

export const focusWritable = (container: HTMLElement): void => {
  const target = WRITABLE.map((selector) => container.querySelector<HTMLElement>(selector)).find(Boolean)
  target?.focus({ preventScroll: true })
}
