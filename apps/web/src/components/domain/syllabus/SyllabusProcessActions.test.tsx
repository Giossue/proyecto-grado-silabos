import { act, fireEvent, render } from "@testing-library/react"
import { createRef, type ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { transitionProcess, type SyllabusProcess } from "@/api/processes"
import { countUnapprovedSyllabi } from "@/components/domain/syllabus/unapprovedSyllabi"
import { SyllabusProcessActions, type SyllabusProcessActionsHandle } from "@/components/domain/syllabus/SyllabusProcessActions"
import { DIALOG_EXIT_MS } from "@/lib/dialogExit"
import { toast } from "@/lib/toast"
import { flush } from "@/test/render"

type ExtensionProps = { open?: boolean; process: SyllabusProcess; onSaved?: (message: string) => void }

const stubs = vi.hoisted(() => ({
  extension: null as ExtensionProps | null,
}))

vi.mock("@/api/processes", () => ({
  transitionProcess: vi.fn(),
}))

vi.mock("@/components/domain/syllabus/unapprovedSyllabi", () => ({ countUnapprovedSyllabi: vi.fn() }))

vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))

vi.mock("@/components/domain/TableActionsMenu", () => ({
  TableActionsMenu: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}))

vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenuItem: ({ disabled, onSelect, children }: { disabled?: boolean; onSelect?: (event: Event) => void; children?: ReactNode }) => (
    <button type="button" className="menu-item" disabled={disabled} onClick={(event) => onSelect?.(event.nativeEvent)}>
      {children}
    </button>
  ),
  DropdownMenuSeparator: () => <div />,
}))

vi.mock("@/components/domain/syllabus/DeadlineExtensionDialog", () => ({
  DeadlineExtensionDialog: (props: ExtensionProps) => {
    stubs.extension = props
    return null
  },
}))

const process = (): SyllabusProcess => ({
  id: "process-1",
  name: "Septiembre-Enero 2026-2027",
  state: "cerrado",
  template: "Plantilla institucional de sílabo",
  period_id: "period-1",
  period_name: "Septiembre-Enero 2026-2027",
  starts_at: "2026-09-22T05:00:00Z",
  due_at: "2027-01-03T04:59:59Z",
  convocations_count: 1,
  configurable: false,
  deletable: false,
  extensions_used: 0,
  delete_block_reason: null,
  extension_limit_on: "2027-02-26",
  extension_block_reason: null,
})

const pausedProcess = () => ({ ...process(), state: "pausado" as const, deletable: true })
const openProcess = () => ({ ...process(), state: "en_curso" as const, deletable: true })

const mountActions = (value = process()) => {
  const onCompleted = vi.fn()
  const ref = createRef<SyllabusProcessActionsHandle>()
  const view = render(<SyllabusProcessActions ref={ref} process={value} onCompleted={onCompleted} />)
  const run = (key: Parameters<SyllabusProcessActionsHandle["run"]>[0]): void => act(() => ref.current!.run(key))

  return { ...view, onCompleted, run }
}

type Mounted = ReturnType<typeof mountActions>

const menuItems = (view: Mounted) => [...view.container.querySelectorAll<HTMLButtonElement>(".menu-item")]
const menuItem = (view: Mounted, label: string) => menuItems(view).find((item) => item.textContent?.includes(label))
const confirmButton = (label: string) => [...document.body.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((button) => button.textContent?.trim() === label)

describe("SyllabusProcessActions", () => {
  afterEach(() => {
    vi.useRealTimers()
    stubs.extension = null
  })

  beforeEach(() => {
    vi.mocked(transitionProcess).mockReset()
    vi.mocked(countUnapprovedSyllabi).mockReset().mockResolvedValue(0)
  })

  it.each(["menú", "botón de la tarjeta"])("pausar desde el %s pide confirmación y solo pausa al confirmar", async (from) => {
    vi.mocked(transitionProcess).mockResolvedValue({ message: "Proceso pausado." })
    const view = mountActions(openProcess())
    const ask = async (): Promise<void> => {
      if (from === "menú") fireEvent.click(menuItem(view, "Pausar")!)
      else view.run("pausar")
      await flush()
    }

    await ask()
    expect(document.body.querySelector('[role="alertdialog"]')?.textContent).toContain("¿Pausar el proceso de sílabos?")
    fireEvent.click(confirmButton("Cancelar")!)
    await flush()
    expect(transitionProcess).not.toHaveBeenCalled()

    await ask()
    fireEvent.click(confirmButton("Pausar")!)
    await flush()
    expect(transitionProcess).toHaveBeenCalledExactlyOnceWith("process-1", "pausar")
    expect(view.onCompleted.mock.calls).toEqual([["Proceso pausado."]])
  })

  it("reanudar sigue directo, sin confirmación", async () => {
    vi.mocked(transitionProcess).mockResolvedValue({ message: "Proceso reanudado." })
    const view = mountActions(pausedProcess())

    fireEvent.click(menuItem(view, "Reanudar")!)
    await flush()
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull()
    expect(transitionProcess).toHaveBeenCalledWith("process-1", "reanudar")
  })

  it("si el servidor rechaza el cambio de estado lo avisa", async () => {
    vi.mocked(transitionProcess).mockRejectedValueOnce(new ApiError("No se puede pausar.", 422))
    const view = mountActions(openProcess())

    fireEvent.click(menuItem(view, "Pausar")!)
    await flush()
    fireEvent.click(confirmButton("Pausar")!)
    await flush()

    expect(toast.error).toHaveBeenCalledWith("No se puede pausar")
    expect(view.onCompleted).not.toHaveBeenCalled()
  })

  it("finalizar pide confirmación y solo finaliza al confirmar", async () => {
    vi.mocked(transitionProcess).mockResolvedValue({ message: "Periodo académico cerrado." })
    const view = mountActions(openProcess())

    expect(menuItems(view).some((item) => item.textContent?.includes("Cerrar"))).toBe(false)
    fireEvent.click(menuItem(view, "Finalizar")!)
    await flush()
    expect(document.body.querySelector('[role="alertdialog"]')?.textContent).toContain("¿Finalizar el proceso de sílabos?")
    expect(transitionProcess).not.toHaveBeenCalled()

    fireEvent.click(confirmButton("Finalizar")!)
    await flush()
    expect(transitionProcess).toHaveBeenCalledWith("process-1", "cerrar")
    expect(view.onCompleted.mock.calls).toEqual([["Periodo académico cerrado."]])
  })

  const askToFinish = async (view: Mounted): Promise<string> => {
    fireEvent.click(menuItem(view, "Finalizar")!)
    await flush()
    return document.body.querySelector('[role="alertdialog"]')!.textContent!
  }

  it.each([
    [12, "Quedan 12 sílabos sin aprobar"],
    [1, "Queda 1 sílabo sin aprobar"],
  ])("al finalizar con %i sin aprobar, la confirmación lo dice", async (total, expected) => {
    vi.mocked(countUnapprovedSyllabi).mockResolvedValue(total)
    expect(await askToFinish(mountActions(openProcess()))).toContain(expected)
    expect(countUnapprovedSyllabi).toHaveBeenCalledExactlyOnceWith("process-1")
  })

  it("al finalizar con todos aprobados no habla de sílabos sin aprobar", async () => {
    expect(await askToFinish(mountActions(openProcess()))).not.toContain("sin aprobar")
  })

  it("mientras cuenta no deja finalizar; si no se puede contar lo dice y deja seguir", async () => {
    let fail: (reason: Error) => void = () => undefined
    vi.mocked(countUnapprovedSyllabi).mockReturnValue(new Promise((_, reject) => (fail = reject)))
    await askToFinish(mountActions(openProcess()))
    expect(confirmButton("Finalizar")!.disabled).toBe(true)

    await act(async () => fail(new TypeError("Failed to fetch")))
    await flush()
    expect(document.body.querySelector('[role="alertdialog"]')!.textContent).toContain("No se pudo consultar cuántos sílabos quedan sin aprobar")
    expect(confirmButton("Finalizar")!.disabled).toBe(false)
  })

  it("pausar no consulta los sílabos sin aprobar", async () => {
    fireEvent.click(menuItem(mountActions(openProcess()), "Pausar")!)
    await flush()
    expect(countUnapprovedSyllabi).not.toHaveBeenCalled()
    expect(confirmButton("Pausar")!.disabled).toBe(false)
  })

  it("un periodo académico pausado también ofrece finalizar", () => {
    const view = mountActions(pausedProcess())
    expect(menuItems(view).some((item) => item.textContent?.includes("Finalizar"))).toBe(true)
  })

  it.each([["en curso", openProcess], ["pausado", pausedProcess]])("no ofrece eliminar un proceso %s", (_state, value) => {
    expect(menuItems(mountActions(value())).some((item) => item.textContent?.includes("Eliminar"))).toBe(false)
  })

  it("un periodo académico cerrado no ofrece finalizar ni eliminar", () => {
    const view = mountActions()
    expect(menuItems(view).some((item) => item.textContent?.includes("Finalizar"))).toBe(false)
    expect(menuItems(view).some((item) => item.textContent?.includes("Eliminar"))).toBe(false)
  })

  it("un periodo académico finalizado ofrece reabrirlo con una nueva fecha", () => {
    const view = mountActions()
    const extend = menuItem(view, "Reabrir")

    expect(extend).toBeDefined()
    expect(extend!.disabled).toBe(false)
    fireEvent.click(extend!)
    expect(stubs.extension!.open).toBe(true)
    expect(stubs.extension!.process).toMatchObject({ id: "process-1", state: "cerrado" })
  })

  it("un periodo académico finalizado que no se puede reabrir desactiva reabrir y dice por qué", () => {
    const view = mountActions({ ...process(), extension_block_reason: "Hay otro periodo académico en curso; finalícelo antes de reabrir este." })
    const extend = menuItem(view, "Reabrir")

    expect(extend?.disabled).toBe(true)
    expect(extend?.textContent).toContain("Hay otro periodo académico en curso; finalícelo antes de reabrir este")
    expect(extend?.textContent).not.toContain("reabrir esta.")
  })

  it("tras prorrogar avisa con el mensaje del servidor cuando el panel ya se cerró", async () => {
    vi.useFakeTimers()
    const view = mountActions()

    view.run("prorrogar")
    await act(async () => {
      stubs.extension!.onSaved?.("Plazo prorrogado. El periodo académico se volvió a abrir.")
      await Promise.resolve()
    })

    expect(view.onCompleted).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(DIALOG_EXIT_MS)
    })
    expect(view.onCompleted.mock.calls).toEqual([["Plazo prorrogado. El periodo académico se volvió a abrir."]])
  })

  it("ofrece prorrogar mientras queden prórrogas", () => {
    const view = mountActions(openProcess())

    expect(menuItem(view, "Prorrogar plazo")?.disabled).toBe(false)
  })

  it("no limita la cantidad de prórrogas", () => {
    const view = mountActions({ ...openProcess(), extensions_used: 5 })

    expect(menuItem(view, "Prorrogar plazo")?.disabled).toBe(false)
  })

  const IMPACT = { affected: true, counted: true, in_progress: 6, keep: 4, lose: 2, back_to_draft: 1, questions: ["Tema", "Objetivo", "Métodos", "Técnicas", "Recursos", "Ambientes", "Horario", "Aula"].map((name, index) => ({ name, syllabi: index === 0 ? 2 : 1 })), options: [{ before: "Alpachca", now: "Alpachaca", syllabi: 3 }], careers: [{ name: "Software", in_progress: 6, keep: 4, lose: 2, back_to_draft: 1 }] }
  const templateChanged = () =>
    new ApiError("La plantilla cambió durante la pausa. Confirme para aplicarla a los sílabos afectados.", 422, {}, { code: "plantilla_cambiada", impact: IMPACT })
  const dialogButton = (name: string): HTMLButtonElement =>
    [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button, [role="alertdialog"] button')].find((button) => button.textContent?.trim() === name)!

  it("resuming after a template change shows the affected syllabi and resumes only after confirming", async () => {
    vi.mocked(transitionProcess).mockRejectedValueOnce(templateChanged()).mockResolvedValueOnce({ message: "Proceso reanudado. Los envíos vuelven a admitirse." })
    const view = mountActions(pausedProcess())

    view.run("reanudar")
    await flush()

    const dialog = document.body.querySelector('[role="dialog"], [role="alertdialog"]')!
    expect(dialog.textContent).toContain("La plantilla cambió durante la pausa. Confirme para aplicarla a los sílabos afectados")
    expect(dialog.textContent).toContain("2 sílabos pierden respuestas que el formulario nuevo ya no acepta; quedan en «Versiones anteriores»")
    expect(dialog.textContent).toContain("La opción que eligió el docente toma el texto corregido")
    expect([...dialog.querySelectorAll("[data-impact-questions] li")].map((item) => item.textContent)).toEqual([
      "«Alpachca» pasa a «Alpachaca», en 3 sílabos",
      "«Tema», en 2 sílabos", "«Objetivo», en 1 sílabo", "«Métodos», en 1 sílabo", "«Técnicas», en 1 sílabo", "«Recursos», en 1 sílabo", "«Ambientes», en 1 sílabo", "Y 2 preguntas más",
    ])
    expect(dialog.textContent).toContain("1 sílabo enviado o aprobado vuelve a borrador y conserva su historial")
    expect(dialog.textContent).toContain("4 sílabos siguen igual")
    expect(transitionProcess).toHaveBeenCalledTimes(1)

    await act(async () => void fireEvent.click(dialogButton("Reanudar")))
    await flush()
    expect(transitionProcess).toHaveBeenNthCalledWith(2, "process-1", "reanudar", { confirmar_rehacer: true })
    expect(view.onCompleted.mock.calls).toEqual([["Proceso reanudado. Los envíos vuelven a admitirse."]])
  })

  it("cancelling the template confirmation leaves the process paused", async () => {
    vi.mocked(transitionProcess).mockRejectedValueOnce(templateChanged())
    const view = mountActions(pausedProcess())
    view.run("reanudar")
    await flush()
    await act(async () => void fireEvent.click(dialogButton("Cancelar")))
    await flush()
    expect(transitionProcess).toHaveBeenCalledTimes(1)
    expect(view.onCompleted).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
