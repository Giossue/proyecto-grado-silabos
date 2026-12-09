import { fireEvent, render } from "@testing-library/react"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { AssistantButton, AssistantDock, AssistantWindow } from "./AssistantWindow"

const css = readFileSync(path.join(__dirname, "../../../app/globals.css"), "utf8")

const assistantWindow = (): HTMLElement | null => document.querySelector<HTMLElement>('aside[aria-label="Asistente IA"]')
const buttonWithText = (text: string, root: ParentNode = document.body): HTMLButtonElement | undefined =>
  [...root.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === text)

describe("ventana del asistente", () => {
  it("se abre a la derecha: en pantallas anchas comparte el espacio con el contenido y en las angostas cubre la pantalla", () => {
    const view = render(<AssistantWindow id="assistant" open onClose={vi.fn()}>Conversación</AssistantWindow>)
    const aside = assistantWindow()!

    expect(aside.className.split(" ")).toEqual(expect.arrayContaining(["fixed", "inset-0", "xl:static", "xl:w-(--layout-assistant-width)", "xl:shrink-0", "xl:border-l"]))
    expect(aside.className).not.toMatch(/rounded|shadow|bottom-24|right-6/)
    expect(aside).toHaveAttribute("data-assistant-window")
    expect(aside.querySelector("h2")?.textContent).toBe("Asistente IA")
    expect(aside.textContent).toContain("Conversación")
    expect(document.activeElement).toBe(aside)
    expect(document.querySelector('[role="dialog"], [aria-modal], [data-slot="sheet-overlay"]')).toBeNull()
    view.unmount()
  })

  it("dentro de la aplicación se dibuja en su lugar junto al contenido", () => {
    const dock = document.createElement("div")
    document.body.append(dock)
    const view = render(
      <AssistantDock.Provider value={dock}>
        <AssistantWindow id="assistant" open onClose={vi.fn()}>Conversación</AssistantWindow>
      </AssistantDock.Provider>,
    )

    expect(dock.contains(assistantWindow())).toBe(true)
    expect(view.container.querySelector("aside")).toBeNull()
    view.unmount()
    dock.remove()
  })

  it("cerrada queda montada y oculta, y la pantalla deja de dejarle espacio", () => {
    const view = render(<AssistantWindow id="assistant" open={false} onClose={vi.fn()}>Conversación</AssistantWindow>)
    const aside = assistantWindow()!

    expect(aside.style.display).toBe("none")
    expect(aside).not.toHaveAttribute("data-assistant-window")
    expect(aside.textContent).toContain("Conversación")
    view.unmount()
  })

  it("«Cerrar» y Escape la cierran; Escape usa primero la acción propia del asistente si la tiene", () => {
    const onClose = vi.fn()
    const onEscape = vi.fn()
    const view = render(<AssistantWindow id="assistant" open onClose={onClose} actions={<button type="button">Nuevo chat</button>}>Conversación</AssistantWindow>)
    const close = buttonWithText("Cerrar", assistantWindow()!)!

    expect(close.querySelector("svg")).not.toBeNull()
    expect(buttonWithText("Nuevo chat", assistantWindow()!)).toBeDefined()
    fireEvent.click(close)
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(assistantWindow()!.querySelector("h2")!, { key: "Escape" })
    expect(onClose).toHaveBeenCalledTimes(2)

    view.rerender(<AssistantWindow id="assistant" open onClose={onClose} onEscape={onEscape}>Conversación</AssistantWindow>)
    fireEvent.keyDown(assistantWindow()!, { key: "Escape" })
    expect(onEscape).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(2)
    view.unmount()
  })

  it("el botón «Asistente IA» lleva icono y texto, dice si la ventana está abierta y muestra la espera", () => {
    const onClick = vi.fn()
    const view = render(<AssistantButton open={false} controls="assistant" tour="teacher-assistant" onClick={onClick} />)
    const button = view.container.querySelector<HTMLButtonElement>('[data-tour="teacher-assistant"]')!

    expect(button.textContent).toBe("Asistente IA")
    expect(button.querySelector("svg")).not.toBeNull()
    expect(button.getAttribute("aria-expanded")).toBe("false")
    expect(button.hasAttribute("aria-controls")).toBe(false)
    expect(button.className).not.toMatch(/\bfixed\b|rounded-full/)
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)

    view.rerender(<AssistantButton open busy controls="assistant" tour="teacher-assistant" onClick={onClick} />)
    expect(button.getAttribute("aria-expanded")).toBe("true")
    expect(button.getAttribute("aria-controls")).toBe("assistant")
    expect(button.querySelector('[role="status"]')).not.toBeNull()
    view.unmount()
  })
})

describe("botones flotantes junto a la ventana del asistente", () => {
  it("sin la ventana, la ayuda y la accesibilidad quedan donde estaban y ya no se apartan de un botón flotante del asistente", () => {
    expect(css).not.toContain("data-floating-anchor")
    expect(css).not.toContain("data-assistant-panel")
    expect(css).toMatch(/body:has\(\.setup-checklist \.driver-checklist-launcher\) \[data-floating-tool\] \{\s*translate: 0 -4rem;/)
    for (const rule of css.match(/^.*\[data-floating-tool\] \{$/gm) ?? []) {
      if (!rule.includes(".setup-checklist")) expect(rule).toContain("body:has([data-assistant-window])")
    }
  })

  it("con la ventana abierta no la tapan: van a su izquierda en pantallas anchas y se ocultan cuando cubre la pantalla", () => {
    expect(css).toMatch(/--layout-assistant-width: [^;]+;/)
    expect(css).toMatch(/@media \(width >= 80rem\) \{\s*body:has\(\[data-assistant-window\]\) \[data-floating-tool\] \{\s*right: calc\(var\(--layout-assistant-width\) \+ 1rem\);/)
    expect(css).toMatch(/@media \(width < 80rem\) \{\s*body:has\(\[data-assistant-window\]\) \[data-floating-tool\] \{\s*visibility: hidden;/)
  })
})
