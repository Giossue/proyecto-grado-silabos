import { act, fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ImportSpreadsheetMenu } from "@/components/domain/ImportSpreadsheetMenu"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/spreadsheet-import", async (importOriginal) => ({ ...(await importOriginal<object>()), downloadImportTemplate: vi.fn(), sendImport: vi.fn() }))

const columns = [{ key: "nombre", label: "Nombre" }]

const renderMenu = () => renderWithProviders(<ImportSpreadsheetMenu title="Importar cuentas" kind="users" templateName="plantilla-usuarios.xlsx" columns={columns} />)

const openMenu = async (): Promise<HTMLElement> => {
  const trigger = screen.getByRole("button", { name: "Más acciones" })
  await act(async () => {
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" })
  })
  return trigger
}

describe("ImportSpreadsheetMenu", () => {
  it("no muestra la importación hasta que se elige en el menú de tres puntos", async () => {
    renderMenu()
    await flush()

    expect(screen.queryByRole("button", { name: "Importar desde Excel" })).toBeNull()
    expect(screen.queryByRole("dialog")).toBeNull()
    await openMenu()
    expect(screen.getByRole("menuitem", { name: "Importar desde Excel" })).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("al elegir «Importar desde Excel» abre la ventana, y al cancelar devuelve el foco a los tres puntos", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderMenu()
    await flush()
    const trigger = await openMenu()

    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Importar desde Excel" }))
    })
    const dialog = await screen.findByRole("dialog", { name: "Importar cuentas" })
    expect(dialog.querySelector("#import-spreadsheet-file")).not.toBeNull()

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
      await vi.runAllTimersAsync()
    })
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(document.activeElement).toBe(trigger)
    vi.useRealTimers()
  })
})
