const KEY = "silabos:barra"

const EXTRAS = { scope: '[data-test="switch-scope"]', checklist: "[data-setup-checklist]" } as const

export type HeaderExtra = keyof typeof EXTRAS

export const rememberHeader = (actions: HTMLDivElement | null): (() => void) | undefined => {
  if (!actions) return undefined
  const observer = new ResizeObserver(() => {
    const user = actions.querySelector<HTMLElement>("[data-user-menu]")?.offsetWidth ?? 0
    if (user === 0) return
    const extras = Object.entries(EXTRAS).flatMap(([name, selector]) => (actions.querySelector(selector) ? [name] : []))
    try {
      localStorage.setItem(KEY, JSON.stringify({ user, extras }))
    } catch {
      return
    }
  })
  observer.observe(actions)

  return () => observer.disconnect()
}
