import { act, fireEvent, render } from "@testing-library/react"
import type { FieldDefinition } from "@superdoc-dev/template-builder"
import { describe, expect, it, vi } from "vitest"
import { WordFieldMenu } from "@/components/domain/configuration/TemplateWordFields"

const field = (clave: string, label: string): FieldDefinition => ({ id: clave, label, metadata: { clave } })
const FIELDS = [field("sistema:firma", "Firma del docente"), field("formulario:campus", "Campus"), field("formulario:objetivo", "Objetivo")]

const mount = (filtered: FieldDefinition[] = FIELDS, filterQuery = "") => {
  const onSelect = vi.fn()
  const onClose = vi.fn()
  const menu = (fields: FieldDefinition[], query: string, isVisible = true) => <WordFieldMenu isVisible={isVisible} availableFields={FIELDS} filteredFields={fields} filterQuery={query} onSelect={onSelect} onClose={onClose} />
  const view = render(menu(filtered, filterQuery))
  return { onSelect, onClose, show: (fields: FieldDefinition[], query: string) => view.rerender(menu(fields, query)), hide: () => view.rerender(menu(FIELDS, "", false)) }
}
const press = (key: string, options: KeyboardEventInit = {}): { swallowed: boolean; reached: boolean } => {
  const reached = vi.fn()
  const sheet = document.createElement("div")
  sheet.addEventListener("keydown", reached)
  document.body.append(sheet)
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options })
  act(() => {
    sheet.dispatchEvent(event)
  })
  sheet.remove()
  return { swallowed: event.defaultPrevented, reached: reached.mock.calls.length > 0 }
}
const active = (): string[] => [...document.body.querySelectorAll<HTMLElement>("[data-word-field-menu] [data-active]")].map((item) => item.textContent!)

describe("WordFieldMenu", () => {
  it("con el cursor en la hoja, las flechas recorren la lista en el orden en que se ve y Enter coloca el campo sin bajar de línea", () => {
    const { onSelect } = mount()
    expect(active()).toEqual(["Campus"])

    expect(press("ArrowDown")).toEqual({ swallowed: true, reached: false })
    expect(active()).toEqual(["Objetivo"])
    press("ArrowDown")
    expect(active()).toEqual(["Firma del docente"])
    press("ArrowDown")
    expect(active()).toEqual(["Campus"])
    press("ArrowUp")
    press("ArrowUp")
    expect(active()).toEqual(["Objetivo"])

    expect(press("Enter")).toEqual({ swallowed: true, reached: false })
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(FIELDS[2])
  })

  it("al escribir para buscar, vuelve a marcar el primero de los que quedan; Tab también lo coloca", () => {
    const { onSelect, show } = mount()
    press("ArrowDown")
    show([FIELDS[0]!, FIELDS[2]!], "o")
    expect(active()).toEqual(["Objetivo"])
    expect(press("Tab")).toEqual({ swallowed: true, reached: false })
    expect(onSelect).toHaveBeenCalledWith(FIELDS[2])
  })

  it("Esc cierra la lista, y Enter también cuando no hay ningún campo con ese nombre", () => {
    const { onSelect, onClose, show } = mount()
    expect(press("Escape")).toEqual({ swallowed: true, reached: false })
    expect(onClose).toHaveBeenCalledTimes(1)

    show([], "zzz")
    expect(press("Enter")).toEqual({ swallowed: true, reached: false })
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it("se cierra antes de que el cursor se mueva a otro lado de la hoja, para no borrar lo que hay en medio", () => {
    const { onClose } = mount()
    const menu = document.body.querySelector<HTMLElement>("[data-word-field-menu]")!
    fireEvent.pointerDown(menu.querySelector('[role="menuitem"]')!)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.pointerDown(document.body)
    expect(onClose).toHaveBeenCalledTimes(1)
    for (const key of ["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]) expect(press(key), key).toEqual({ swallowed: false, reached: true })
    expect(onClose).toHaveBeenCalledTimes(7)
  })

  it("las letras siguen llegando a la hoja, y con la lista cerrada no toca ninguna tecla", () => {
    const { onSelect, onClose, hide } = mount()
    expect(press("c")).toEqual({ swallowed: false, reached: true })
    expect(press("Enter", { isComposing: true })).toEqual({ swallowed: false, reached: true })

    hide()
    for (const key of ["Enter", "ArrowDown", "Escape", "ArrowLeft"]) expect(press(key), key).toEqual({ swallowed: false, reached: true })
    fireEvent.pointerDown(document.body)
    expect(onSelect).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })
})
