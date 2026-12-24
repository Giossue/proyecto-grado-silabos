import { scrollBehavior } from "@/lib/motion"

// Where one writes first: the first match in page order would be the editor's «Negrita» button, which opens its tooltip.
const WRITABLE = ["[aria-invalid='true']", "[contenteditable='true']", "textarea", "input:not([aria-hidden='true'])", "[role='combobox']", "button"]

const firstShown = (container: HTMLElement, selector: string): HTMLElement | undefined =>
  [...container.querySelectorAll<HTMLElement>(selector)].find((element) => element.closest("[hidden]") === null)

export const focusWritable = (container: HTMLElement): void => {
  const target = WRITABLE.map((selector) => firstShown(container, selector)).find(Boolean)
  const seen = target?.closest("[data-missing-cell]") ?? container
  seen.scrollIntoView({ behavior: scrollBehavior(), block: "center" })
  target?.focus({ preventScroll: true })
}
