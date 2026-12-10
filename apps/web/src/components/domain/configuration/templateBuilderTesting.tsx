import { act, fireEvent } from "@testing-library/react"
import { expect, vi } from "vitest"

export const settle = async (rounds = 4): Promise<void> => {
  for (let round = 0; round < rounds; round += 1) {
    await act(async () => {
      if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0)
      else await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

export const body = (): HTMLElement => document.body
export const byText = (selector: string, text: string): HTMLElement | undefined =>
  [...body().querySelectorAll<HTMLElement>(selector)].find((element) => element.textContent?.trim() === text)
export const byLabel = (label: string): HTMLButtonElement | null => body().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
export const click = async (element: Element | null | undefined): Promise<void> => {
  expect(element).toBeTruthy()
  fireEvent.click(element as Element)
  await settle()
}
export const press = async (element: Element | null | undefined, key = "Enter"): Promise<void> => {
  expect(element).toBeTruthy()
  fireEvent.keyDown(element as Element, { key })
  await settle()
}
export const typeInto = async (label: string, value: string): Promise<void> => {
  fireEvent.change(body().querySelector(`[aria-label="${label}"]`)!, { target: { value } })
  await settle()
}
export type FillerChoice = "Nadie (texto fijo)" | "Docente"
/** The card «Ajustes» switch «El docente puede modificarlo»: on = docente, off = texto fijo. */
export const teacherSwitch = (root: ParentNode = body()): HTMLButtonElement | null => root.querySelector<HTMLButtonElement>("[data-field-filler] [data-teacher-edits]")
export const fillerOn = (root: ParentNode = body()): FillerChoice | undefined => {
  const control = teacherSwitch(root)
  if (!control) return undefined
  return control.getAttribute("aria-checked") === "true" ? "Docente" : "Nadie (texto fijo)"
}
export const chooseFiller = async (choice: FillerChoice, root: ParentNode = body()): Promise<void> => {
  const control = teacherSwitch(root)
  expect(control, choice).toBeTruthy()
  if (fillerOn(root) !== choice) await click(control)
}
/** Opens the top-bar «Ajustes de la plantilla» window on its «Datos» or «Diseño» tab. */
export const openTemplateSettings = async (tab: "Datos" | "Diseño"): Promise<HTMLElement> => {
  await click(body().querySelector("[data-form-topbar] [data-form-settings-button]"))
  const window = body().querySelector<HTMLElement>("[data-form-settings]")
  expect(window, tab).toBeTruthy()
  const trigger = [...window!.querySelectorAll<HTMLElement>('[role="tab"]')].find((item) => item.textContent?.trim() === tab)
  expect(trigger, tab).toBeTruthy()
  fireEvent.mouseDown(trigger!, { button: 0 })
  fireEvent.focus(trigger!)
  await settle()
  expect(trigger!.getAttribute("aria-selected"), tab).toBe("true")
  return window!
}
export const menuItems = (): HTMLElement[] => [...body().querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')]
export const chooseMenuItem = async (text: string): Promise<void> => {
  await click(menuItems().find((item) => item.textContent?.trim() === text))
}
