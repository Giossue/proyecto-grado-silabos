import { fireEvent, screen } from "@testing-library/react"
import { useState, type ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { updateAcademicRecord } from "@/api/academic"
import { ApiError } from "@/api/client"
import { CatalogEditDialog } from "@/components/domain/academic/CatalogEditDialog"
import { PurgeConfirmDialog } from "@/components/PurgeConfirmDialog"
import { buttonNamed, buttonWithText } from "@/components/domain/academic/academicTestUtils"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/academic", () => ({ updateAcademicRecord: vi.fn() }))
// jsdom cannot decode images
vi.mock("@/lib/logoPrepare", () => ({ prepareLogoFile: vi.fn().mockResolvedValue(new File(["png"], "logo.png", { type: "image/png" })) }))

type DialogProps = ComponentProps<typeof CatalogEditDialog>

beforeEach(() => {
  vi.mocked(updateAcademicRecord).mockReset().mockResolvedValue({ message: "Facultad actualizada." })
})

const base: DialogProps = {
  entity: "facultad",
  recordId: "faculty-1",
  recordName: "Facultad de Ciencias",
  faculties: [],
  logoUrl: "https://api.example.test/logos/faculty-1.png",
  showTrigger: false,
}

function Harness(props: Partial<DialogProps>) {
  const [open, setOpen] = useState(true)

  return (
    <>
      <button type="button" onClick={() => setOpen(false)}>
        Cerrar desde fuera
      </button>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir desde fuera
      </button>
      <CatalogEditDialog {...base} {...props} open={open} onOpenChange={setOpen} />
    </>
  )
}

const mountDialog = async (extra: Partial<DialogProps> = {}) => {
  const view = renderWithProviders(<Harness {...extra} />)
  await flush()

  return view
}
const editingDialog = async (extra: Partial<DialogProps> = {}) => {
  const view = await mountDialog(extra)
  fireEvent.click(buttonWithText("Editar")!)
  await flush()

  return view
}
const rename = async (value: string): Promise<void> => {
  fireEvent.change(document.querySelector<HTMLInputElement>('input[id^="edit-name-"]')!, { target: { value } })
  await flush()
}

describe("CatalogEditDialog · logo de la facultad", () => {
  it("las acciones del pie solo aparecen al editar", async () => {
    const { PowerOff } = await import("lucide-react")
    await mountDialog({ actions: [{ key: "status", label: "Desactivar facultad", icon: PowerOff }] })
    const action = () => document.body.querySelector('[aria-label="Desactivar facultad"]')
    expect(action()).toBeNull()

    fireEvent.click(buttonWithText("Editar")!)
    await flush()
    expect(action()).not.toBeNull()
  })

  it("abre primero los datos en solo lectura, con Editar; al editar permite cambiar y Cancelar vuelve a los datos", async () => {
    await mountDialog()
    const name = () => document.body.querySelector<HTMLInputElement>('input[id^="edit-name-"]')!

    expect(name().disabled).toBe(true)
    expect(document.body.querySelector(`label[for="${name().id}"]`)!.textContent).toContain("Nombre de facultad")
    expect(buttonWithText("Guardar cambios")).toBeUndefined()

    fireEvent.click(buttonWithText("Editar")!)
    await flush()
    expect(name().disabled).toBe(false)
    expect(buttonWithText("Guardar cambios")).toBeDefined()

    fireEvent.click(buttonWithText("Cancelar")!)
    await flush()
    expect(name().disabled).toBe(true)
    expect(buttonWithText("Editar")).toBeDefined()
  })

  const logoPicker = (): HTMLInputElement => document.body.querySelector<HTMLInputElement>('[data-logo-current] ~ input[type="file"]')!
  const chooseLogo = async (): Promise<void> => {
    fireEvent.change(logoPicker(), { target: { files: [new File(["jpg"], "nuevo.jpg", { type: "image/jpeg" })] } })
    await flush()
  }

  it("«Reemplazar» solo abre el selector de imágenes, sin zona de carga, opciones ni «Mantener el logo actual»", async () => {
    await editingDialog()
    const replace = buttonNamed("Reemplazar")!
    const click = vi.spyOn(logoPicker(), "click")

    expect(replace.closest("[data-logo-current]")).not.toBeNull()
    fireEvent.click(replace)
    await flush()

    expect(click).toHaveBeenCalledOnce()
    expect(document.body.querySelector('img[alt="Logo actual de la facultad"]')).not.toBeNull()
    expect(document.body.textContent).not.toContain("Arrastre su imagen aquí")
    expect(document.body.textContent).not.toContain("Quitar el fondo blanco")
    expect(buttonNamed("Mantener el logo actual")).toBeUndefined()
  })

  it("la imagen elegida se ve en lugar del logo actual y se envía al guardar", async () => {
    await editingDialog()
    const URLs = { createObjectURL: vi.fn(() => "blob:nuevo-logo"), revokeObjectURL: vi.fn() }
    Object.assign(URL, URLs)
    await chooseLogo()

    expect(document.body.querySelector<HTMLImageElement>('img[alt="Logo actual de la facultad"]')?.getAttribute("src")).toBe("blob:nuevo-logo")
    fireEvent.submit(document.body.querySelector("form")!)
    await flush()
    const payload = vi.mocked(updateAcademicRecord).mock.calls[0]![2] as FormData
    expect((payload.get("logo") as File).name).toBe("logo.png")
  })

  it("en solo lectura no ofrece reemplazar el logo", async () => {
    await mountDialog()

    expect(document.body.querySelector('img[alt="Logo actual de la facultad"]')).not.toBeNull()
    expect(buttonNamed("Reemplazar")).toBeUndefined()
  })

  it("en la ficha, el logo actual se abre en grande", async () => {
    await mountDialog()

    fireEvent.click(buttonNamed("Ver el logo en grande")!)
    await flush()
    const preview = screen.getByRole("dialog", { name: "Logo de Facultad de Ciencias" })
    expect(preview.querySelector<HTMLImageElement>('img[alt="Logo de Facultad de Ciencias"]')?.src).toBe("https://api.example.test/logos/faculty-1.png")
    expect(preview.textContent).toContain("Así se verá en los sílabos")
  })

  it("al cerrar sin guardar, vuelve a mostrar el logo actual", async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:nuevo-logo"), revokeObjectURL: vi.fn() })
    await editingDialog()
    await chooseLogo()

    fireEvent.click(screen.getByText("Cerrar desde fuera"))
    await flush()
    fireEvent.click(screen.getByText("Abrir desde fuera"))
    await flush()
    expect(document.body.querySelector<HTMLImageElement>('img[alt="Logo actual de la facultad"]')?.src).toBe("https://api.example.test/logos/faculty-1.png")
  })

})

describe("CatalogEditDialog · periodo académico activo", () => {
  it("con el periodo académico activo deja los campos y el botón deshabilitados, sin aviso dentro del diálogo", async () => {
    await editingDialog({ lockReason: "Periodo académico activo" })

    expect(document.body.textContent).not.toContain("Hay un periodo académico activo")
    expect([...document.body.querySelectorAll<HTMLInputElement>('input[id^="edit-"]')].every((input) => input.disabled)).toBe(true)
    expect(buttonWithText("Editar")!.disabled).toBe(true)
  })
})

describe("CatalogEditDialog · cambios que devuelven sílabos enviados", () => {
  const PURGE = "Este cambio devolverá 1 sílabo enviado o aprobado a borrador"
  const saveAskingPurge = async (): Promise<void> => {
    vi.mocked(updateAcademicRecord)
      .mockRejectedValueOnce(new ApiError("Confirme", 422, { purge_required: [PURGE], purge_count: ["1"] }))
      .mockResolvedValueOnce({ message: "Facultad actualizada." })
    renderWithProviders(
      <>
        <Harness />
        <PurgeConfirmDialog />
      </>,
    )
    await flush()
    fireEvent.click(buttonWithText("Editar")!)
    await flush()
    await rename("Facultad con otro nombre")
    fireEvent.click(buttonWithText("Guardar cambios")!)
    await flush()
    await flush()
  }
  const purgeDialog = (): HTMLElement | undefined =>
    screen.queryAllByRole("dialog").find((dialog) => dialog.textContent?.includes("¿Continuar con este cambio?"))

  it("si el cambio devuelve sílabos a borrador, pregunta y reenvía con confirm_purge solo al pulsar «Continuar»", async () => {
    await saveAskingPurge()

    expect(updateAcademicRecord).toHaveBeenCalledTimes(1)
    expect(purgeDialog()?.textContent).toContain(PURGE)
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }))
    await flush()
    await flush()

    expect(updateAcademicRecord).toHaveBeenCalledTimes(2)
    const resent = vi.mocked(updateAcademicRecord).mock.calls[1]!
    expect(resent[0]).toBe("facultad")
    expect(resent[1]).toBe("faculty-1")
    expect((resent[2] as FormData).get("confirm_purge")).toBe("1")
    expect((resent[2] as FormData).get("nombre")).toBe("Facultad con otro nombre")
    expect((vi.mocked(updateAcademicRecord).mock.calls[0]![2] as FormData).get("confirm_purge")).toBeNull()
  })

  it("«Cancelar» no reenvía nada, no muestra error y deja la edición como estaba", async () => {
    await saveAskingPurge()

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    await flush()
    await flush()

    expect(updateAcademicRecord).toHaveBeenCalledTimes(1)
    expect(purgeDialog()).toBeUndefined()
    expect(document.querySelector<HTMLInputElement>('input[id^="edit-name-"]')!.value).toBe("Facultad con otro nombre")
    expect(document.body.textContent).not.toContain("No se pudo guardar")
    expect(document.body.textContent).not.toContain(PURGE)
    expect(buttonWithText("Guardar cambios")!.disabled).toBe(false)
  })

  it("la facultad no tiene campo de campus y no lo envía al guardar", async () => {
    await editingDialog()
    expect(document.body.querySelector('[id^="edit-campus-"]')).toBeNull()
    expect(document.body.textContent).not.toMatch(/campus/i)

    await rename("Facultad renovada")
    fireEvent.click(buttonWithText("Guardar cambios")!)
    await flush()

    const sent = vi.mocked(updateAcademicRecord).mock.calls[0]![2] as FormData
    expect(sent.get("nombre")).toBe("Facultad renovada")
    expect(sent.has("campus")).toBe(false)
  })
})

describe("CatalogEditDialog · facultad sin configuración de bibliotecas", () => {
  it("muestra solo los datos, sin pestañas ni bibliotecas, y sin cambios no deja guardar", async () => {
    await editingDialog()

    expect(document.querySelector('[role="tab"]')).toBeNull()
    expect(document.querySelector('[role="checkbox"]')).toBeNull()
    expect(document.body.textContent).not.toMatch(/bibliotecas/i)
    expect(buttonWithText("Guardar cambios")!.disabled).toBe(true)
    await rename("Facultad renombrada")
    expect(buttonWithText("Guardar cambios")!.disabled).toBe(false)
    fireEvent.click(buttonWithText("Guardar cambios")!)
    await flush()
    expect((vi.mocked(updateAcademicRecord).mock.calls[0]![2] as FormData).has("catalog_libraries")).toBe(false)
  })
})
