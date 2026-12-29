import { fireEvent } from "@testing-library/react"
import { useState, type ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createAcademicRecord } from "@/api/academic"
import { CatalogRecordDialog } from "@/components/domain/academic/CatalogRecordDialog"
import { buttonWithText } from "@/components/domain/academic/academicTestUtils"
import { formFailures, shownFailure } from "@/test/formFailures"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/academic", () => ({ createAcademicRecord: vi.fn() }))
vi.mock("@/lib/logoPrepare", () => ({
  loadLogo: vi.fn().mockResolvedValue({ image: {}, transparent: true }),
  prepareLogo: vi.fn().mockResolvedValue(new File(["png"], "logo.png", { type: "image/png" })),
  prepareLogoFile: vi.fn().mockResolvedValue(new File(["png"], "logo.png", { type: "image/png" })),
}))

const options = { faculties: [], modalityOptions: [] } as unknown as ComponentProps<typeof CatalogRecordDialog>["options"]
const body = (): HTMLElement => document.body
const sent = (): FormData => vi.mocked(createAcademicRecord).mock.calls[0]![1] as FormData
const saved = vi.fn()

function Harness({ entity }: { entity: "facultad" | "carrera" }) {
  const [open, setOpen] = useState(true)

  return <CatalogRecordDialog entity={entity} options={options} showTrigger={false} open={open} onOpenChange={setOpen} onSaved={saved} />
}

const mountDialog = async (entity: "facultad" | "carrera" = "facultad") => {
  renderWithProviders(<Harness entity={entity} />)
  await flush()
}
const fillData = async (withLogo = true): Promise<void> => {
  fireEvent.change(body().querySelector("#catalog-name")!, { target: { value: "Facultad de Salud" } })
  if (withLogo) {
    fireEvent.change(body().querySelector<HTMLInputElement>("#faculty-logo")!, { target: { files: [new File(["x"], "logo.png", { type: "image/png" })] } })
  }
  await flush()
}
const submit = async (): Promise<void> => {
  fireEvent.submit(body().querySelector("form")!)
  await flush()
}

describe("Nueva facultad", () => {
  beforeEach(() => {
    vi.mocked(createAcademicRecord).mockReset().mockResolvedValue({ message: "Facultad creada." })
    saved.mockReset()
    URL.createObjectURL = vi.fn(() => "blob:logo")
    URL.revokeObjectURL = vi.fn()
  })

  it("se crea en un solo paso con nombre y logo, sin elegir bibliotecas", async () => {
    await mountDialog()
    await fillData()

    expect(buttonWithText("Siguiente")).toBeUndefined()
    expect(body().querySelector('[role="checkbox"]')).toBeNull()
    expect(body().textContent).not.toMatch(/bibliotecas/i)
    fireEvent.click(buttonWithText("Crear facultad")!)
    await flush()

    expect(sent().has("catalog_libraries")).toBe(false)
    expect(sent().get("nombre")).toBe("Facultad de Salud")
    expect(sent().has("campus")).toBe(false)
    expect(sent().get("logo")).toBeInstanceOf(File)
    expect(saved.mock.calls).toEqual([["Facultad creada."]])
  })

  it("sin datos, el botón sigue encendido y al pulsarlo marca el nombre y el logo, con el foco en el nombre", async () => {
    await mountDialog()

    expect(buttonWithText("Crear facultad")!.disabled).toBe(false)
    fireEvent.click(buttonWithText("Crear facultad")!)
    await flush()

    expect(createAcademicRecord).not.toHaveBeenCalled()
    expect(body().textContent).toContain("El campo nombre es obligatorio")
    expect(body().textContent).toContain("Cargue el logo de la facultad")
    expect(document.activeElement).toBe(body().querySelector("#catalog-name"))
  })

  it.each(formFailures("No se pudo crear la facultad. Inténtelo de nuevo"))("si %s, la ventana lo dice y no se cierra", async (_, reason, message) => {
    vi.mocked(createAcademicRecord).mockReset().mockRejectedValue(reason)
    await mountDialog()
    await fillData()
    await submit()

    expect(shownFailure()).toBe(message)
    expect(body().querySelector<HTMLInputElement>("#catalog-name")!.value).toBe("Facultad de Salud")
    expect(saved).not.toHaveBeenCalled()
  })

  it("el logo es obligatorio: sin logo no crea la facultad", async () => {
    await mountDialog()
    await fillData(false)

    expect(body().querySelector<HTMLInputElement>("#faculty-logo")?.required).toBe(true)
    await submit()

    expect(body().textContent).toContain("Cargue el logo de la facultad")
    expect(document.activeElement).toBe(body().querySelector("[data-file-dropzone]"))
    expect(createAcademicRecord).not.toHaveBeenCalled()
  })
})
