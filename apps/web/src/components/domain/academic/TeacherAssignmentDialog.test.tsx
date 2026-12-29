import { fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createCareerRecord, type TeacherAssignments } from "@/api/career-academics"
import { ApiError } from "@/api/client"
import { TeacherAssignmentDialog } from "@/components/domain/academic/TeacherAssignmentDialog"
import { buttonWithText } from "@/components/domain/academic/academicTestUtils"
import { formFailures, shownFailure } from "@/test/formFailures"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/career-academics", () => ({ createCareerRecord: vi.fn() }))

const TEACHER = "01a1c5ba-2222-7000-8000-000000000001"
const PARALLEL = "01a1c5ba-2222-7000-8000-000000000002"
const options = { teacherUsers: [{ id: TEACHER, name: "Ana Torres", email: "ana@example.test" }], parallels: [{ id: PARALLEL, label: "Algoritmos · A" }] } as unknown as TeacherAssignments["options"]

const onSaved = vi.fn()
const onOpenChange = vi.fn()
const teacher = (): HTMLElement => screen.getByRole("combobox", { name: /Docente/ })
const parallel = (): HTMLElement => screen.getByRole("combobox", { name: /Materia y paralelo/ })

const mountDialog = async () => {
  renderWithProviders(<TeacherAssignmentDialog options={options} showTrigger={false} open onOpenChange={onOpenChange} onSaved={onSaved} />)
  await flush()
}
const send = async (): Promise<void> => {
  fireEvent.click(buttonWithText("Asignar docencia")!)
  await flush()
}
const choose = async (box: () => HTMLElement, name: RegExp): Promise<void> => {
  const actor = userEvent.setup()
  await actor.click(box())
  await actor.click(await screen.findByRole("option", { name }))
  await flush()
}

describe("TeacherAssignmentDialog", () => {
  beforeEach(() => {
    vi.mocked(createCareerRecord).mockReset().mockResolvedValue({ message: "Docente asignado." } as never)
    onSaved.mockReset()
    onOpenChange.mockReset()
  })

  it("el botón está siempre encendido: marca lo que falta y lleva el foco al primero", async () => {
    await mountDialog()
    expect(buttonWithText("Asignar docencia")!.disabled).toBe(false)
    await send()

    expect(createCareerRecord).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("El campo docente es obligatorio")
    expect(document.body.textContent).toContain("El campo paralelo es obligatorio")
    expect(document.activeElement).toBe(teacher())

    await choose(teacher, /Ana Torres/)
    expect(document.body.textContent).not.toContain("El campo docente es obligatorio")
    await send()
    expect(document.activeElement).toBe(parallel())
  })

  it("con todo elegido asigna y cierra", async () => {
    await mountDialog()
    await choose(teacher, /Ana Torres/)
    await choose(parallel, /Algoritmos/)
    await send()

    expect(createCareerRecord).toHaveBeenCalledExactlyOnceWith("asignacion_docente", { user_id: TEACHER, parallel_id: PARALLEL })
    expect(onSaved.mock.calls).toEqual([["Docente asignado."]])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it.each([...formFailures("No se pudo asignar el docente"), ["el error es de un campo", new ApiError("Datos no válidos", 422, { parallel_id: ["El paralelo ya tiene docente."] }), null]] as [string, unknown, string | null][])("si %s, la ventana lo dice y no se cierra", async (_, reason, message) => {
    vi.mocked(createCareerRecord).mockReset().mockRejectedValue(reason)
    await mountDialog()
    await choose(teacher, /Ana Torres/)
    await choose(parallel, /Algoritmos/)
    await send()

    expect(shownFailure()).toBe(message)
    if (message === null) expect(document.body.textContent).toContain("El paralelo ya tiene docente")
    expect(onSaved).not.toHaveBeenCalled()
    expect(buttonWithText("Asignar docencia")!.disabled).toBe(false)
  })
})
