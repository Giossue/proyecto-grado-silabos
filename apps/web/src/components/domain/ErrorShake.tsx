"use client"

import { useEffect } from "react"

/*
 * La sacudida de un campo con error, adaptada de «Error state shake» de transitions.dev. Se monta una
 * vez para toda la app: sacude el campo que pasa a tener error y, al volver a guardar, los que siguen así.
 */
const INVALID = '[aria-invalid="true"]'
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)"
const FRAMES: Keyframe[] = [
  { translate: "0px", easing: EASE },
  { translate: "6px", offset: 0.2857, easing: EASE },
  { translate: "-6px", offset: 0.5714, easing: EASE },
  { translate: "4px", offset: 0.7857, easing: EASE },
  { translate: "0px" },
]

const running = new WeakMap<Element, Animation>()

const withoutMotion = (): boolean => {
  const root = document.documentElement
  return root.dataset.a11yReduceEffects === "true" || root.dataset.motion === "none" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
}

function shake(control: Element): void {
  if (withoutMotion()) return
  const target = control.closest('[data-slot="input-group"]') ?? control
  if (typeof target.animate !== "function") return
  running.get(target)?.cancel()
  running.set(target, target.animate(FRAMES, { duration: 280 }))
}

export function ErrorShake() {
  useEffect(() => {
    // Mientras se escribe no se sacude: el campo se movería bajo el cursor.
    let typing = false
    const typed = (): void => {
      typing = true
    }
    const acted = (): void => {
      typing = false
    }
    const pressed = (event: KeyboardEvent): void => {
      if (event.key === "Enter") typing = false
    }
    const submitted = (event: Event): void => {
      typing = false
      const form = event.target as Element
      // Dos cuadros: React ya volvió a pintar lo que la validación marcó.
      requestAnimationFrame(() => requestAnimationFrame(() => form.querySelectorAll(INVALID).forEach(shake)))
    }

    const observer = new MutationObserver((changes) => {
      for (const { target, oldValue } of changes) {
        const control = target as Element
        if (oldValue === "true" || control.getAttribute("aria-invalid") !== "true") continue
        if (typing && control.contains(document.activeElement)) continue
        shake(control)
      }
    })
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["aria-invalid"], attributeOldValue: true })
    document.addEventListener("input", typed, true)
    document.addEventListener("click", acted, true)
    document.addEventListener("keydown", pressed, true)
    document.addEventListener("submit", submitted, true)

    return () => {
      observer.disconnect()
      document.removeEventListener("input", typed, true)
      document.removeEventListener("click", acted, true)
      document.removeEventListener("keydown", pressed, true)
      document.removeEventListener("submit", submitted, true)
    }
  }, [])

  return null
}
