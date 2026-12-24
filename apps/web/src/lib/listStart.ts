const LISTS = 'table, ul, [role="list"]'

const listBefore = (pagination: Element): HTMLElement | null => {
  let found: HTMLElement | null = null
  for (let node = pagination.previousElementSibling; node; node = node.previousElementSibling) {
    if (node instanceof HTMLElement && node.tagName !== "HEADER" && (node.matches(LISTS) || node.querySelector(LISTS))) found = node
  }

  return found
}

/** Sube al principio de la lista que está encima de la paginación, si quedó fuera de la vista. */
export const showListStart = (pagination: Element | null): void => {
  const list = pagination ? listBefore(pagination) : null
  if (!list) return
  const covered = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
  const scroller = list.closest('[data-slot="scroll-area-viewport"]')?.getBoundingClientRect().top ?? 0
  if (list.getBoundingClientRect().top >= Math.max(covered, scroller)) return
  list.style.scrollMarginTop = "1rem"
  list.scrollIntoView({ block: "start" })
}
