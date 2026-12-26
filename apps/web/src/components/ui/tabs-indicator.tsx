"use client"

import { useLayoutEffect, useRef } from "react"

/**
 * El fondo de la pestaña elegida, que se desliza hasta la siguiente. Adaptado de «Tabs sliding» de
 * transitions.dev; «Reducir efectos» y el movimiento reducido se atienden en motion.css de ui-core.
 */
type Box = { x: number; y: number; width: number; height: number }

/** Cambiar de pantalla crea las pestañas de nuevo: se recuerda un momento dónde estaba el fondo. */
const REMEMBER_MS = 3000
const left = new Map<string, { box: Box; at: number }>()

const boxOf = (tab: HTMLElement): Box => ({ x: tab.offsetLeft, y: tab.offsetTop, width: tab.offsetWidth, height: tab.offsetHeight })

function place(pill: HTMLElement, box: Box): void {
  pill.style.transform = `translate(${box.x}px, ${box.y}px)`
  pill.style.width = `${box.width}px`
  pill.style.height = `${box.height}px`
}

/** Coloca sin deslizar. */
function snap(pill: HTMLElement, box: Box): void {
  pill.style.transition = "none"
  place(pill, box)
  void pill.offsetWidth
  pill.style.transition = ""
}

export function TabsIndicator({ name }: { name: string | undefined }) {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const pill = ref.current
    const list = pill?.parentElement
    if (!pill || !list) return

    let shown: Box | null = null
    const update = (): void => {
      const chosen = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      // Sin medidas (oculta o sin diseño) la pestaña conserva su fondo propio.
      if (!chosen || chosen.offsetWidth === 0) {
        list.removeAttribute("data-indicator")
        pill.hidden = true
        delete pill.dataset.placed
        shown = null
        return
      }
      const box = boxOf(chosen)
      const appearing = !pill.dataset.placed
      pill.hidden = false
      list.setAttribute("data-indicator", "")
      if (appearing) {
        const before = name ? left.get(name) : undefined
        snap(pill, before && Date.now() - before.at < REMEMBER_MS ? before.box : box)
        pill.dataset.placed = "true"
      }
      place(pill, box)
      shown = box
    }

    update()
    const selection = new MutationObserver(update)
    selection.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] })
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update)
    sizes?.observe(list)
    list.querySelectorAll('[role="tab"]').forEach((tab) => sizes?.observe(tab))

    return () => {
      selection.disconnect()
      sizes?.disconnect()
      if (name && shown) left.set(name, { box: shown, at: Date.now() })
    }
  }, [name])

  return (
    <span
      ref={ref}
      hidden
      aria-hidden="true"
      data-slot="tabs-indicator"
      className="pointer-events-none absolute top-0 left-0 rounded-md bg-primary shadow-surface transition-[translate,transform,width,height] duration-(--motion-duration-slow) ease-(--motion-ease-emphasized)"
    />
  )
}
