import { act, fireEvent, render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { AssistantButton, AssistantDock, AssistantWindow } from "./AssistantWindow"


const assistantWindow = (): HTMLElement | null => document.querySelector<HTMLElement>('aside[aria-label="Asistente IA"]')
const buttonWithText = (text: string, root: ParentNode = document.body): HTMLButtonElement | undefined =>
  [...root.querySelectorAll<HTMLButtonElement>("button")].find((button) => (button.getAttribute("aria-label") ?? button.textContent?.trim()) === text)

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

  it("al abrirse entra desde la derecha", () => {
    const view = render(<AssistantWindow id="assistant" open onClose={vi.fn()}>Conversación</AssistantWindow>)

    expect(assistantWindow()!).toHaveClass("assistant-window")
    expect(assistantWindow()!).not.toHaveAttribute("data-closing")
    view.unmount()
  })

  it("al cerrarse sale hacia la derecha y después se oculta", () => {
    const style = document.createElement("style")
    style.textContent = ".assistant-window { animation-name: assistant-enter; }"
    document.head.append(style)
    const view = render(<AssistantWindow id="assistant" open onClose={vi.fn()}>Conversación</AssistantWindow>)
    view.rerender(<AssistantWindow id="assistant" open={false} onClose={vi.fn()}>Conversación</AssistantWindow>)
    const aside = assistantWindow()!

    expect(aside.style.display).toBe("")
    expect(aside).toHaveAttribute("data-closing")
    expect(aside).toHaveAttribute("inert")
    fireEvent.animationEnd(aside)
    expect(aside.style.display).toBe("none")
    expect(aside).not.toHaveAttribute("data-assistant-window")

    view.rerender(<AssistantWindow id="assistant" open onClose={vi.fn()}>Conversación</AssistantWindow>)
    expect(aside.style.display).toBe("")
    expect(aside).not.toHaveAttribute("data-closing")
    expect(aside).not.toHaveAttribute("inert")
    view.unmount()
    style.remove()
  })

  it("con «Reducir efectos» se oculta al cerrar sin esperar", () => {
    const view = render(<AssistantWindow id="assistant" open onClose={vi.fn()}>Conversación</AssistantWindow>)
    view.rerender(<AssistantWindow id="assistant" open={false} onClose={vi.fn()}>Conversación</AssistantWindow>)
    expect(assistantWindow()!.style.display).toBe("none")
    view.unmount()
  })

  it("si el navegador no anima el cierre, la ventana se oculta igual", () => {
    vi.useFakeTimers()
    const view = render(<AssistantWindow id="assistant" open onClose={vi.fn()}>Conversación</AssistantWindow>)
    view.rerender(<AssistantWindow id="assistant" open={false} onClose={vi.fn()}>Conversación</AssistantWindow>)
    act(() => vi.advanceTimersByTime(400))
    expect(assistantWindow()!.style.display).toBe("none")
    vi.useRealTimers()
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
    expect(close.textContent).toBe("")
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
