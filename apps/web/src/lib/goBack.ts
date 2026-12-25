import { pathOf } from "@/lib/routeTable"

type BackRouter = { back: () => void; push: (href: string) => void }

let previous: string | null = null

export const trackNavigation = (to: string, from: string | null): void => {
  if (from !== null && pathOf(to) === pathOf(from)) return
  previous = from
}

/** Si a esta pantalla se llegó desde esa lista. */
export const cameFrom = (listPath: string): boolean => previous !== null && pathOf(previous) === pathOf(listPath)

export const goBack = (router: BackRouter, listPath: string): void => {
  if (cameFrom(listPath)) router.back()
  else router.push(listPath)
}
