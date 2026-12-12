import { act, fireEvent } from "@testing-library/react"
import { useState, type ComponentProps } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { setAcademicRecordStatus } from "@/api/academic"
import { CatalogActions } from "@/components/domain/academic/CatalogActions"
import { buttonWithText } from "@/components/domain/academic/academicTestUtils"
import { DIALOG_EXIT_MS } from "@/lib/dialogExit"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/academic", () => ({
  deleteAcademicRecord: vi.fn().mockResolvedValue({ message: "Eliminado." }),
  setAcademicRecordStatus: vi.fn().mockResolvedValue({ message: "Registro desactivado sin borrar su historial." }),
  updateAcademicRecord: vi.fn(),
}))
const process = vi.hoisted(() => ({ props: null as null | { onSaved?: (message: string) => void } }))
vi.mock("@/components/domain/syllabus/SyllabusProcessDialog", () => ({
  SyllabusProcessDialog: (props: { onSaved?: (message: string) => void }) => {
    process.props = props
    return null
  },
}))

type ActionsProps = ComponentProps<typeof CatalogActions>

const changed = vi.fn()
const base: Omit<ActionsProps, "editOpen" | "onEditOpenChange"> = {
  entity: "facultad",
  recordId: "r1",
  recordName: "Software",
  active: true,
  onChanged: changed,
}

function Harness(props: Partial<ActionsProps>) {
  const [open, setOpen] = useState(true)

  return <CatalogActions {...base} {...props} editOpen={open} onEditOpenChange={setOpen} />
}

const open = async (props: Partial<ActionsProps>) => {
  const view = renderWithProviders(<Harness {...props} />)
  await flush()
  const edit = buttonWithText("Editar")
  if (edit && !edit.disabled) fireEvent.click(edit)
  await flush()

  return view
}

beforeEach(() => {
  changed.mockReset()
  vi.mocked(setAcademicRecordStatus).mockClear()
})
afterEach(() => vi.useRealTimers())

describe("CatalogActions", () => {
  it("una facultad no se elimina: se desactiva con confirmación, desde la hoja de edición", async () => {
    await open({ entity: "facultad", recordName: "Ingeniería" })

    expect(document.body.querySelector('button[aria-label="Eliminar"]')).toBeNull()
    expect(document.body.querySelector('button[aria-label^="Acciones para"]')).toBeNull()
    fireEvent.click(document.body.querySelector<HTMLButtonElement>('button[aria-label="Desactivar facultad"]')!)
    await flush()
    vi.useFakeTimers()
    fireEvent.click(buttonWithText("Desactivar")!)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(setAcademicRecordStatus).toHaveBeenCalledWith("facultad", "r1", false)
    expect(changed).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DIALOG_EXIT_MS)
    })
    expect(changed.mock.calls[0]).toEqual(["Registro desactivado sin borrar su historial."])
  })

  it("una facultad con carreras activas tiene Desactivar deshabilitado y dice por qué", async () => {
    await open({ entity: "facultad", recordName: "Ingeniería", active: true, deactivateBlockedReason: "No se puede desactivar: tiene 2 carreras activas" })

    expect(document.body.querySelector<HTMLButtonElement>('button[aria-label="Desactivar facultad"]')!.disabled).toBe(true)
    expect(document.body.textContent).toContain("No se puede desactivar: tiene 2 carreras activas")
  })

  it("con un proceso de sílabos bloqueando no se abre la hoja ni hay acciones", async () => {
    await open({ entity: "facultad", lockReason: "Proceso de sílabos activo" })

    expect(document.body.querySelector('button[aria-label="Desactivar facultad"]')).toBeNull()
  })

  it("avisa que abrió el proceso de sílabos cuando el formulario terminó de cerrarse", async () => {
    await open({ entity: "periodo", recordName: "2026-2027" })
    vi.useFakeTimers()
    act(() => process.props!.onSaved!("Proceso de sílabos abierto."))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(changed).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DIALOG_EXIT_MS)
    })
    expect(changed.mock.calls).toEqual([["Proceso de sílabos abierto."]])
  })

  it("un período sigue teniendo Eliminar", async () => {
    await open({ entity: "periodo", recordName: "2026-2027" })

    expect(document.body.querySelector('button[aria-label="Eliminar"]')).not.toBeNull()
    expect(document.body.querySelector('button[aria-label^="Desactivar"]')).toBeNull()
  })
})
