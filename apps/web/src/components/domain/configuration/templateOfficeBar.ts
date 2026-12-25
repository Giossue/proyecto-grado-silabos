export type OfficeBack = HTMLElement | "broken" | null

const LONG_MENU = ".toolbar .btn-slot:has(.icon-custom) .dropdown-submenu > .dropdown-menu"

export const OFFICE_BAR_STYLES = [
  ".toolbar .silabos-back li { border-top-left-radius: var(--toolbar-tab-radius, 0); border-top-right-radius: var(--toolbar-tab-radius, 0); }",
  ".toolbar .silabos-back svg { vertical-align: -2px; margin-right: 6px; }",
  `${LONG_MENU} { max-height: calc(100vh - 16px); overflow-y: auto; scrollbar-width: thin; }`,
].join("\n")

/** ONLYOFFICE toma la rueda del ratón para la hoja: aquí desplaza el submenú de «Variables» que no cabe en la pantalla. */
export const scrollLongMenus = (page: Document): void =>
  page.addEventListener(
    "wheel",
    (event) => {
      const menu = event.target instanceof page.defaultView!.Element ? event.target.closest(LONG_MENU) : null
      if (!menu) return
      event.preventDefault()
      event.stopImmediatePropagation()
      menu.scrollTop += event.deltaY
    },
    { capture: true, passive: false },
  )

const placeForBack = (page: Document): HTMLElement | null => {
  const row = page.querySelector(".toolbar .box-tabs")
  if (!row) return null
  const section = page.createElement("section")
  section.className = "tabs silabos-back"
  const list = page.createElement("ul")
  section.append(list)
  row.prepend(section)
  return list
}

export const whenBackFits = (page: Document, found: (place: HTMLElement) => void): (() => void) => {
  const look = (): boolean => {
    const place = placeForBack(page)
    if (place) found(place)
    return place !== null
  }
  if (look()) return () => undefined
  const observer = new MutationObserver(() => {
    if (look()) observer.disconnect()
  })
  observer.observe(page.body, { childList: true, subtree: true })
  return () => observer.disconnect()
}
