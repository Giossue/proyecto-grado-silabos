import { afterEach, describe, expect, it } from "vitest"
import { pointerOnFields } from "@/components/domain/configuration/templateOfficeFields"

const hint = (text: string): HTMLElement => {
  const element = document.body.appendChild(document.createElement("div"))
  element.className = "tooltip-inner"
  element.textContent = text
  element.getClientRects = () => [{}] as unknown as DOMRectList
  return element
}
const settle = () => new Promise((resolve) => setTimeout(resolve))

afterEach(() => {
  document.body.replaceChildren()
  document.body.className = ""
})

describe("el cursor sobre los campos de la hoja", () => {
  it("es el de un enlace mientras el cartel del campo está a la vista, y vuelve al soltarlo", async () => {
    const stop = pointerOnFields(document)
    const shown = hint("Respuesta del formulario: Campus universitario")
    await settle()
    expect(document.body.classList.contains("silabos-sobre-campo")).toBe(true)

    shown.remove()
    await settle()
    expect(document.body.classList.contains("silabos-sobre-campo")).toBe(false)
    stop()
  })

  it("el cartel de un dato del sistema también cuenta, y el de otra cosa no", async () => {
    const stop = pointerOnFields(document)
    hint("Zoom del documento")
    await settle()
    expect(document.body.classList.contains("silabos-sobre-campo")).toBe(false)

    hint("Dato del sistema: Nombre de la facultad")
    await settle()
    expect(document.body.classList.contains("silabos-sobre-campo")).toBe(true)
    stop()
    expect(document.body.classList.contains("silabos-sobre-campo")).toBe(false)
  })
})
