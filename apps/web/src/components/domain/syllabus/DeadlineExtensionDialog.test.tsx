import { act, fireEvent, render } from "@testing-library/react"
import type { ComponentProps, ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { extendProcessDeadline, type SyllabusProcess } from "@/api/processes"
import type { DatePicker as RealDatePicker } from "@/components/DatePicker"
import { DeadlineExtensionDialog } from "@/components/domain/syllabus/DeadlineExtensionDialog"
import { formFailures, shownFailure } from "@/test/formFailures"
import { flush } from "@/test/render"

type PickerProps = ComponentProps<typeof RealDatePicker>

const stubs = vi.hoisted(() => ({ sliding: false, picker: null as PickerProps | null }))

vi.mock("@/api/processes", () => ({ extendProcessDeadline: vi.fn() }))

vi.mock("@/components/DatePicker", () => ({
  DatePicker: (props: PickerProps) => {
    stubs.picker = props
    return <input id={props.id} value={props.value ?? ""} aria-required={props.required ? "true" : undefined} onChange={(event) => props.onValueChange?.(event.target.value)} />
  },
}))

vi.mock("@/components/domain/FormModal", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/domain/FormModal")>()
  type Props = ComponentProps<typeof actual.FormModal>

  return {
    FormModal: (props: Props) => {
      if (!stubs.sliding) return <actual.FormModal {...props} />
      const close = (): void => props.onOpenChange?.(false)
      const children = props.children as ReactNode | ((slot: { close: () => void }) => ReactNode)

      return <div data-modal data-state={props.open ? "open" : "closed"}>{typeof children === "function" ? children({ close }) : children}</div>
    },
  }
})

const process = (extensionsUsed = 0, state: SyllabusProcess["state"] = "en_curso"): SyllabusProcess => ({
  id: "process-1",
  name: "Octubre-Febrero 2026-2027",
  state,
  template: "Plantilla institucional de sílabo",
  period_id: "period-1",
  period_name: "Octubre-Febrero 2026-2027",
  starts_at: "2026-10-01",
  due_at: "2026-11-20",
  convocations_count: 1,
  configurable: false,
  deletable: true,
  extensions_used: extensionsUsed,
  delete_block_reason: null,
  extension_limit_on: "2027-02-26",
  extension_block_reason: null,
})

const submitButton = (): HTMLButtonElement => document.body.querySelector<HTMLButtonElement>('button[type="submit"]')!
const submit = async (): Promise<void> => {
  fireEvent.submit(document.body.querySelector<HTMLFormElement>("form")!)
  await flush()
}
const chooseDate = async (value: string): Promise<void> => {
  fireEvent.change(document.body.querySelector<HTMLInputElement>("#extension-due")!, { target: { value } })
  await flush()
}

const mountDialog = (value = process()) => {
  const onSaved = vi.fn()
  const view = render(<DeadlineExtensionDialog process={value} open onOpenChange={vi.fn()} onSaved={onSaved} />)

  return { ...view, onSaved }
}

const mountControlled = (value = process()) => {
  const onSaved = vi.fn()
  const view = (open: boolean) => <DeadlineExtensionDialog process={value} open={open} onOpenChange={(next) => rendered.rerender(view(next))} onSaved={onSaved} />
  const rendered = render(view(true))

  return { ...rendered, onSaved, setOpen: (open: boolean) => rendered.rerender(view(open)) }
}

describe("DeadlineExtensionDialog", () => {
  beforeEach(() => {
    vi.mocked(extendProcessDeadline).mockReset().mockResolvedValue({ message: "Plazo prorrogado." })
  })

  afterEach(() => {
    stubs.sliding = false
    stubs.picker = null
    document.body.innerHTML = ""
  })

  it("extends only the delivery deadline without asking for a stage", async () => {
    const { unmount, onSaved } = mountDialog()
    await flush()

    expect(document.body.textContent).toContain("Nueva fecha límite de entrega")
    expect(document.body.textContent).not.toContain("Etapa")

    await chooseDate("2027-02-15")
    expect(document.body.querySelector("#extension-reason")).toBeNull()

    await submit()

    expect(extendProcessDeadline).toHaveBeenCalledWith("process-1", { due_at: "2027-02-15" })
    expect(onSaved.mock.calls).toEqual([["Plazo prorrogado."]])
    unmount()
  })

  it("al guardar cierra sin borrar la fecha, y la borra al volver a abrir", async () => {
    stubs.sliding = true
    const { container, unmount, setOpen } = mountControlled()
    await flush()
    await chooseDate("2027-02-15")
    await submit()

    expect(container.querySelector("[data-modal]")!.getAttribute("data-state")).toBe("closed")
    expect(stubs.picker!.value).toBe("2027-02-15")
    setOpen(false)
    setOpen(true)
    await flush()
    expect(stubs.picker!.value).toBe("")
    unmount()
  })

  it.each(formFailures("No se pudo prorrogar el plazo de entrega. Inténtelo de nuevo"))("si %s, la ventana lo dice y conserva la fecha", async (_, reason, message) => {
    vi.mocked(extendProcessDeadline).mockReset().mockRejectedValue(reason)
    const { unmount, onSaved } = mountDialog()
    await flush()
    await chooseDate("2027-02-15")
    await submit()

    expect(shownFailure()).toBe(message)
    expect(stubs.picker!.value).toBe("2027-02-15")
    expect(onSaved).not.toHaveBeenCalled()
    unmount()
  })

  it("al reabrir, el fallo habla de reabrir", async () => {
    vi.mocked(extendProcessDeadline).mockReset().mockRejectedValue(new TypeError("Failed to fetch"))
    const { unmount } = mountDialog(process(0, "cerrado"))
    await flush()
    await chooseDate("2027-02-15")
    await submit()

    expect(shownFailure()).toBe("No se pudo reabrir el proceso de sílabos. Inténtelo de nuevo")
    unmount()
  })

  it("no cuenta prórrogas: no hay un máximo", async () => {
    const { unmount } = mountDialog(process(4))
    await flush()
    expect(document.body.textContent).not.toMatch(/Prórroga \d+ de/)
    unmount()
  })

  it("no deja elegir después del último día de clases, sin explicarlo bajo el campo", async () => {
    const { unmount } = mountDialog()
    await flush()

    expect(stubs.picker!.maxValue).toBe("2027-02-26")
    expect(document.body.textContent).not.toContain("último día de clases")
    expect(document.body.textContent).not.toContain("Debe ser posterior")
    unmount()
  })

  it.each([
    ["el día siguiente al plazo vigente", "2099-11-30", "en_curso", "2099-12-01"],
    ["también al reabrir uno finalizado", "2099-11-20", "cerrado", "2099-11-21"],
  ] as const)("el primer día que se puede elegir es %s", async (_, due_at, state, first) => {
    const { unmount } = mountDialog({ ...process(0, state), due_at, extension_limit_on: "2100-02-26" })
    await flush()
    expect(stubs.picker!.minValue).toBe(first)
    unmount()
  })

  it("con el plazo ya vencido, el primer día que se puede elegir es hoy", async () => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date())
    for (const state of ["en_curso", "cerrado"] as const) {
      const { unmount } = mountDialog({ ...process(0, state), due_at: "2020-03-02" })
      await flush()
      expect(stubs.picker!.minValue).toBe(today)
      unmount()
    }
  })

  it("en un proceso de sílabos abierto no habla de reabrir", async () => {
    const { unmount } = mountDialog()
    await flush()

    expect(document.body.textContent).not.toContain("se vuelve a abrir")
    expect(submitButton().textContent).toContain("Prorrogar entrega")
    expect(submitButton().dataset.variant).toBeUndefined()
    unmount()
  })

  it("en un proceso de sílabos finalizado ofrece reabrirlo y pasa el mensaje del servidor", async () => {
    vi.mocked(extendProcessDeadline).mockResolvedValueOnce({ message: "Plazo prorrogado y proceso reabierto." })
    const { unmount, onSaved } = mountDialog(process(0, "cerrado"))
    await flush()

    expect(document.body.textContent).toContain("Reabrir el proceso de sílabos")
    expect(document.body.textContent).toContain("El proceso se reabre con la nueva fecha")
    expect(submitButton().textContent).toContain("Reabrir")
    await chooseDate("2027-02-15")
    await submit()

    expect(extendProcessDeadline).toHaveBeenCalledWith("process-1", { due_at: "2027-02-15" })
    expect(onSaved.mock.calls).toEqual([["Plazo prorrogado y proceso reabierto."]])
    unmount()
  })

  const IMPACT = { affected: true, counted: true, in_progress: 5, keep: 3, lose: 1, back_to_draft: 1, careers: [] }
  const confirmButton = (name: string): HTMLButtonElement =>
    [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button, [role="alertdialog"] button')].find((button) => button.textContent?.trim() === name)!

  it("si la plantilla cambió tras finalizar, muestra los sílabos afectados y reenvía con confirmar_rehacer solo al confirmar", async () => {
    vi.mocked(extendProcessDeadline)
      .mockRejectedValueOnce(new ApiError("La plantilla cambió después de finalizar.", 422, {}, { code: "plantilla_cambiada", impact: IMPACT }))
      .mockResolvedValueOnce({ message: "Plazo prorrogado y proceso reabierto." })
    const { unmount, onSaved } = mountDialog(process(0, "cerrado"))
    await flush()
    await chooseDate("2027-02-15")
    await submit()

    expect(extendProcessDeadline).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain("1 sílabo pierde respuestas que el formulario nuevo ya no acepta")
    await act(async () => void fireEvent.click(confirmButton("Prorrogar y aplicar")))
    await flush()
    expect(extendProcessDeadline).toHaveBeenNthCalledWith(2, "process-1", { due_at: "2027-02-15", confirmar_rehacer: true })
    expect(onSaved.mock.calls).toEqual([["Plazo prorrogado y proceso reabierto."]])
    unmount()
  })

  it("si hay cambios pendientes, los muestra y reenvía con confirmar_cambios solo al confirmar", async () => {
    vi.mocked(extendProcessDeadline)
      .mockRejectedValueOnce(new ApiError("Hubo cambios.", 422, {}, { code: "cambios_pendientes", counts: { to_draft: 2, restarted: 1, removed: 3 } }))
      .mockResolvedValueOnce({ message: "Plazo prorrogado y proceso reabierto." })
    const { unmount, onSaved } = mountDialog(process(0, "cerrado"))
    await flush()
    await chooseDate("2027-02-15")
    await submit()

    expect(document.body.textContent).toContain("2 sílabos vuelven a borrador y conservan su contenido")
    expect(document.body.textContent).toContain("1 sílabo empieza de cero porque cambió su docente")
    expect(document.body.textContent).toContain("3 sílabos sin iniciar se eliminan porque su materia ya no genera sílabo")
    await act(async () => void fireEvent.click(confirmButton("Prorrogar y aplicar")))
    await flush()
    expect(extendProcessDeadline).toHaveBeenNthCalledWith(2, "process-1", { due_at: "2027-02-15", confirmar_cambios: true })
    expect(onSaved.mock.calls).toEqual([["Plazo prorrogado y proceso reabierto."]])
    unmount()
  })

  it("si cambiaron la plantilla y otros datos, una sola confirmación manda las dos marcas", async () => {
    vi.mocked(extendProcessDeadline)
      .mockRejectedValueOnce(new ApiError("La plantilla cambió.", 422, {}, { code: "plantilla_cambiada", impact: IMPACT, pending_counts: { to_draft: 0, restarted: 1, removed: 0 } }))
      .mockResolvedValueOnce({ message: "Plazo prorrogado y proceso reabierto." })
    const { unmount } = mountDialog(process(0, "cerrado"))
    await flush()
    await chooseDate("2027-02-15")
    await submit()
    expect(document.body.textContent).toContain("1 sílabo empieza de cero porque cambió su docente")
    await act(async () => void fireEvent.click(confirmButton("Prorrogar y aplicar")))
    await flush()
    expect(extendProcessDeadline).toHaveBeenCalledTimes(2)
    expect(extendProcessDeadline).toHaveBeenNthCalledWith(2, "process-1", { due_at: "2027-02-15", confirmar_rehacer: true, confirmar_cambios: true })
    unmount()
  })

  it("al cancelar la confirmación no prorroga", async () => {
    vi.mocked(extendProcessDeadline).mockRejectedValueOnce(new ApiError("Hubo cambios.", 422, {}, { code: "cambios_pendientes", counts: { to_draft: 1, restarted: 0, removed: 0 } }))
    const { unmount, onSaved } = mountDialog(process(0, "cerrado"))
    await flush()
    await chooseDate("2027-02-15")
    await submit()
    await act(async () => void fireEvent.click(confirmButton("Cancelar")))
    await flush()
    expect(extendProcessDeadline).toHaveBeenCalledTimes(1)
    expect(onSaved).not.toHaveBeenCalled()
    unmount()
  })
})
