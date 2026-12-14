const OVER_FIELD = "silabos-sobre-campo"
const FIELD_HINT = /^(Dato del sistema|Respuesta del formulario): /

export const FIELD_CURSOR_STYLES = `body.${OVER_FIELD} #id_viewer_overlay { cursor: pointer !important; }`

const hintShown = (page: Document): boolean =>
  Array.from(page.querySelectorAll<HTMLElement>(".tooltip-inner")).some((hint) => FIELD_HINT.test(hint.textContent ?? "") && hint.getClientRects().length > 0)

export const pointerOnFields = (page: Document): (() => void) => {
  const update = (): void => {
    page.body.classList.toggle(OVER_FIELD, hintShown(page))
  }
  const watcher = new MutationObserver(update)
  watcher.observe(page.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] })
  return () => {
    watcher.disconnect()
    page.body.classList.remove(OVER_FIELD)
  }
}
