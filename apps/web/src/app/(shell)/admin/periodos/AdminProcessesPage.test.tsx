import { setupChecklistState } from "@/state/setupChecklist"
import { act, fireEvent } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { toast } from "@/lib/toast"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import AdminProcessesPage from "./AdminProcessesPage"

const api = vi.hoisted(() => ({ getAcademicGovernance: vi.fn(), getProcesses: vi.fn(), getSession: vi.fn(), getDashboard: vi.fn() }))
const stubs = vi.hoisted(() => ({ inlineSelect: false, stubOptions: false, rowChanged: null as ((message: string) => void) | null }))

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/academic", async (importOriginal) => ({ ...(await importOriginal<object>()), getAcademicGovernance: api.getAcademicGovernance }))
vi.mock("@/api/processes", async (importOriginal) => ({ ...(await importOriginal<object>()), getProcesses: api.getProcesses }))
vi.mock("@/api/session", () => ({ getSession: api.getSession }))
vi.mock("@/api/dashboard", () => ({ getDashboard: api.getDashboard }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock("@/components/domain/PageFrame", () => ({
  PageFrame: ({ title, banner, actions, children }: { title: string; banner?: ReactNode; actions?: ReactNode; children?: ReactNode }) => (
    <main>
      {banner}
      <h1>{title}</h1>
      {actions}
      {children}
    </main>
  ),
}))
vi.mock("@/components/domain/syllabus/ConvocationPeriodDialog", () => ({
  ConvocationPeriodDialog: ({ open, onOpenChange }: { open?: boolean; onOpenChange?: (open: boolean) => void }) => (
    <button type="button" data-period-dialog data-open={String(Boolean(open))} onClick={() => onOpenChange?.(true)} />
  ),
}))
vi.mock("@/components/domain/syllabus/ConvocationRowActions", () => ({
  ConvocationRowActions: ({ onChanged }: { onChanged?: (message: string) => void }) => {
    stubs.rowChanged = onChanged ?? null
    return null
  },
}))
vi.mock("@/components/domain/syllabus/ConvocationOptionsDialog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/domain/syllabus/ConvocationOptionsDialog")>()

  return { ...actual, ConvocationOptionsDialog: (props: Parameters<typeof actual.ConvocationOptionsDialog>[0]) => (stubs.stubOptions ? null : <actual.ConvocationOptionsDialog {...props} />) }
})
vi.mock("@/components/ui/select", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/select")>()
  const inline = <P extends { children?: ReactNode },>(Original: (props: P) => ReactNode) =>
    function Inline(props: P) {
      return stubs.inlineSelect ? <div>{props.children}</div> : <Original {...props} />
    }

  return {
    ...actual,
    Select: inline(actual.Select),
    SelectTrigger: inline(actual.SelectTrigger),
    SelectContent: inline(actual.SelectContent),
    SelectGroup: inline(actual.SelectGroup),
    SelectValue: (props: Parameters<typeof actual.SelectValue>[0]) => (stubs.inlineSelect ? null : <actual.SelectValue {...props} />),
    SelectItem: (props: Parameters<typeof actual.SelectItem>[0]) =>
      stubs.inlineSelect ? (
        <div data-option data-value={props.value}>
          {props.children}
        </div>
      ) : (
        <actual.SelectItem {...props} />
      ),
  }
})

const period = (id: string, code: string, process: { id: string; state: "en_curso" | "pausado" | "cerrado" } | null, lockReason: string | null = null) => ({
  id, code, starts_on: "2026-09-29", ends_on: "2027-03-01", status: "en_curso", status_label: "En curso", institutional_process: process, lock_reason: lockReason,
})
const processOf = (state: "en_curso" | "cerrado") => ({ id: "pr1", name: "Convocatoria", state, template: "x", period_id: "p1", period_name: "Septiembre-Marzo 2026-2027", starts_at: "2026-10-01", due_at: "2026-10-20", convocations_count: 0, configurable: true, deletable: true, extensions_used: 0, delete_block_reason: null, extension_limit_on: "2027-03-31", extension_block_reason: null })
const closedProcess = processOf("cerrado")
const finished = () => {
  api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
  api.getAcademicGovernance.mockResolvedValue({ lock_reason: null, catalogs: { faculties: [], careers: [], periods: [
    { ...period("p0", "Abril-Agosto 2026", { id: "pr0", state: "cerrado" }), starts_on: "2026-04-01", ends_on: "2026-08-28" }, period("p1", "Septiembre-Marzo 2026-2027", { id: "pr1", state: "cerrado" }),
  ] }, options: {} })
  api.getProcesses.mockResolvedValue({ processes: [{ ...closedProcess, id: "pr0", period_id: "p0", starts_at: "2026-04-06", due_at: "2026-04-20" }, closedProcess], template: null, periods: [], active_process: null })
}

const mountPage = () => renderWithProviders(<AdminProcessesPage />)
const periodDialog = (container: HTMLElement) => container.querySelector("[data-period-dialog]")!

beforeEach(() => {
  navigation.reset("/admin/periodos")
  api.getDashboard.mockResolvedValue({ metrics: [], setup: null, deadline: null, coordination_convocation: null })
})
afterEach(() => {
  document.body.innerHTML = ""
  vi.clearAllMocks()
  vi.useRealTimers()
  stubs.inlineSelect = false
  stubs.stubOptions = false
  stubs.rowChanged = null
})

describe("AdminProcessesPage", () => {
  it("el proceso abierto va en su tarjeta y los demás periodos en la tabla", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ lock_reason: null, catalogs: { faculties: [], careers: [], periods: [
      period("p1", "Septiembre-Marzo 2026-2027", { id: "pr1", state: "en_curso" }), period("p2", "Abril-Agosto 2027", null),
    ] }, options: {} })
    api.getProcesses.mockResolvedValue({ processes: [processOf("en_curso")], template: null, periods: [], active_process: null })
    const { container, unmount } = mountPage()
    await flush()

    const rows = [...container.querySelectorAll("tbody tr")]
    expect(rows).toHaveLength(1)
    expect(container.querySelector('[aria-label="Proceso de sílabos en curso"]')!.textContent).toContain("En curso")
    expect([...container.querySelectorAll("h2")].at(-1)!.textContent).toBe("Otros periodos")
    expect(rows[0]!.textContent).toContain("Sin iniciar")
    expect(rows[0]!.textContent).not.toContain("Sin fechas")
    expect([...rows[0]!.querySelectorAll("td")].map((cell) => cell.textContent)).toContain("—")
    expect(container.textContent).not.toContain("Periodo académico en curso")
    expect(periodDialog(container)).toBeNull()
    unmount()
  })

  it("con el proceso en pausa tampoco sale «Nuevo periodo académico», aunque falten requisitos", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ lock_reason: null, catalogs: { faculties: [], careers: [], periods: [period("p1", "Septiembre-Marzo 2026-2027", { id: "pr1", state: "pausado" })] }, options: {} })
    api.getProcesses.mockResolvedValue({ processes: [{ ...processOf("en_curso"), state: "pausado" }], template: null, periods: [], active_process: null })
    api.getDashboard.mockResolvedValue({ metrics: [], setup: { title: "Antes de empezar", intro: "", done: 0, total: 1, started: true, ready: false, steps: [] }, deadline: null, coordination_convocation: null })
    const { container, getByRole, unmount } = mountPage()
    await flush()

    expect(getByRole("region", { name: /proceso de sílabos/i }).textContent).toContain("Pausado")
    expect(periodDialog(container)).toBeNull()
    unmount()
  })

  it("la tarjeta del proceso en curso muestra el plazo y las acciones, sin cifras, y debajo la tabla dice que no hay periodos anteriores", async () => {
    vi.setSystemTime(new Date("2026-10-05T12:00:00"))
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ lock_reason: null, catalogs: { faculties: [], careers: [], periods: [period("p1", "Septiembre-Marzo 2026-2027", { id: "pr1", state: "en_curso" })] }, options: {} })
    api.getProcesses.mockResolvedValue({ processes: [processOf("en_curso")], template: null, periods: [], active_process: null })
    api.getDashboard.mockResolvedValue({
      metrics: [
        { key: "progress", label: "Avance del proceso", value: 18, suffix: "%", hint: "2 de 11 sílabos aprobados" },
        { key: "in_review", label: "Pendientes de revisión", value: 1, suffix: null, hint: "En Coordinación o Biblioteca" },
        { key: "with_teacher", label: "Pendientes del docente", value: 8, suffix: null, hint: "7 sin iniciar" },
      ],
      setup: null, deadline: null, coordination_convocation: null,
    })
    const { container, getByRole, unmount } = mountPage()
    await flush()
    const card = getByRole("region", { name: "Proceso de sílabos en curso" })

    expect(card.textContent).toContain("Quedan 15 días")
    expect([...card.querySelectorAll("p")].map((line) => line.textContent!.split(":")[0])).toEqual(["Plazo de elaboración", "Periodo académico"])
    expect(card.querySelector("dl")).toBeNull()
    expect(card.querySelector('[role="progressbar"]')).toBeNull()
    expect([...card.querySelectorAll("button")].map((button) => button.textContent || button.getAttribute("aria-label"))).toEqual(["Acciones del proceso"])
    expect([...container.querySelectorAll("h2")].at(-1)!.textContent).toBe("Periodos anteriores")
    expect(container.textContent).toContain("No hay periodos anteriores")
    expect(container.querySelector("table, #processes-search")).toBeNull()
    fireEvent.keyDown(getByRole("button", { name: "Acciones del proceso" }), { key: "Enter" })
    await flush()
    const options = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    expect(options.map((option) => option.querySelector("span")!.firstChild!.textContent)).toEqual(["Pausar", "Prorrogar plazo", "Finalizar"])
    fireEvent.click(options.at(-1)!)
    await flush()
    expect(document.body.textContent).toContain("¿Finalizar el proceso de sílabos?")
    unmount()
  })

  it("debajo de la tarjeta, los periodos que ya pasaron salen como «Periodos anteriores»", async () => {
    finished()
    const { container, unmount } = mountPage()
    await flush()

    expect([...container.querySelectorAll("h2")].at(-1)!.textContent).toBe("Periodos anteriores")
    expect([...container.querySelectorAll("tbody tr")].map((row) => row.querySelector("button")!.getAttribute("aria-label"))).toEqual(["Abril-Agosto 2026"])
    unmount()
  })

  it("ordena por periodo al pulsar el encabezado y marca aria-sort en esa columna", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ lock_reason: null, catalogs: { faculties: [], careers: [], periods: [
      { ...period("p1", "Septiembre-Marzo 2026-2027", null), starts_on: "2026-09-29" }, { ...period("p2", "Abril-Agosto 2026", null), starts_on: "2026-04-01" },
    ] }, options: {} })
    api.getProcesses.mockResolvedValue({ processes: [], template: null, periods: [], active_process: null })
    const { container, getByRole, unmount } = mountPage()
    await flush()
    const codes = () => [...container.querySelectorAll("tbody tr td:first-child button")].map((cell) => cell.getAttribute("aria-label"))

    expect(codes()).toEqual(["Septiembre-Marzo 2026-2027", "Abril-Agosto 2026"])
    fireEvent.click(getByRole("button", { name: "Periodo" }))

    expect(codes()).toEqual(["Abril-Agosto 2026", "Septiembre-Marzo 2026-2027"])
    expect(getByRole("columnheader", { name: "Periodo" }).getAttribute("aria-sort")).toBe("ascending")
    expect(getByRole("columnheader", { name: "Elaboración de sílabos" }).hasAttribute("aria-sort")).toBe(false)
    expect(container.querySelector("tbody tr td:first-child time")?.getAttribute("dateTime")).toBe("2026-04-01")
    unmount()
  })

  it("sin el logo de una facultad «Nuevo periodo académico» abre «Antes de empezar» en vez del formulario", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ lock_reason: null, catalogs: { faculties: [], careers: [], periods: [] }, options: {} })
    api.getProcesses.mockResolvedValue({ processes: [], template: null, periods: [], active_process: null })
    const step = (key: string, done: boolean) => ({ key, label: `Paso ${key}`, hint: `Pista ${key}`, done, action: null })
    api.getDashboard.mockResolvedValue({
      metrics: [],
      setup: { title: "Antes de empezar", intro: "", done: 1, total: 6, started: false, ready: false, steps: [step("faculties", false), step("careers", true), step("accounts", true), step("coordinators", true), step("template", true), step("process", false)] },
      deadline: null, coordination_convocation: null,
    })
    const { container, queryByRole } = mountPage()
    await flush()

    expect(queryByRole("region")).toBeNull()
    expect(container.textContent).toContain("No hay periodos académicos registradosCree el primero con «Nuevo periodo académico»")
    expect(document.body.textContent).not.toContain("para abrir un periodo académico")
    const requests = setupChecklistState.openRequests.value
    fireEvent.click(periodDialog(container))
    await flush()
    expect(setupChecklistState.openRequests.value).toBe(requests + 1)
    expect(periodDialog(container).getAttribute("data-open")).toBe("false")
  })

  it("con pasos pendientes que no impiden abrir, «Nuevo periodo académico» abre el formulario", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ lock_reason: null, catalogs: { faculties: [], careers: [], periods: [] }, options: {} })
    api.getProcesses.mockResolvedValue({ processes: [], template: null, periods: [], active_process: null })
    api.getDashboard.mockResolvedValue({
      metrics: [],
      setup: { title: "Antes de empezar", intro: "", done: 0, total: 1, started: false, ready: true, steps: [{ key: "coordinators", label: "Paso", hint: "Pista", done: false, action: null }] },
      deadline: null, coordination_convocation: null,
    })
    const { container } = mountPage()
    await flush()
    const requests = setupChecklistState.openRequests.value
    fireEvent.click(periodDialog(container))
    await flush()
    expect(periodDialog(container).getAttribute("data-open")).toBe("true")
    expect(setupChecklistState.openRequests.value).toBe(requests)
  })

  it("sin proceso en curso, la misma tarjeta muestra cómo terminó el último y deja abrir otro periodo", async () => {
    vi.setSystemTime(new Date("2026-12-22T12:00:00"))
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ lock_reason: "Periodo académico cerrado", catalogs: { faculties: [], careers: [], periods: [{ ...period("p1", "Julio-Diciembre 2026", { id: "pr1", state: "cerrado" }), starts_on: "2026-07-17", ends_on: "2026-12-18" }] }, options: {} })
    api.getProcesses.mockResolvedValue({ processes: [{ ...closedProcess, starts_at: "2026-11-27", due_at: "2026-12-18", extension_block_reason: "El plazo ya llega al último día de clases (18/12/2026)." }], template: null, periods: [], active_process: null })
    api.getDashboard.mockResolvedValue({
      metrics: [
        { key: "progress", label: "Avance del proceso", value: 18, suffix: "%", hint: "2 de 11 sílabos aprobados" },
        { key: "with_teacher", label: "Pendientes del docente", value: 8, suffix: null, hint: "7 sin iniciar" },
        { key: "in_review", label: "Pendientes de revisión", value: 1, suffix: null, hint: "Quedaron en Coordinación o Biblioteca" },
      ],
      setup: null, deadline: null, coordination_convocation: null,
    })
    const { container, getByRole, unmount } = mountPage()
    await flush()
    const card = getByRole("region", { name: "Último proceso de sílabos" })

    expect(card.textContent).toContain("Finalizado")
    expect([...card.querySelectorAll("time")].map((time) => time.getAttribute("dateTime"))).toEqual(["2026-11-27", "2026-12-18", "2026-07-17", "2026-12-18"])
    expect(card.querySelector("dl")).toBeNull()
    expect(card.querySelector('[role="progressbar"]')).toBeNull()
    expect(card.textContent).not.toMatch(/Quedan? \d|plazo venció/)
    expect(card.querySelectorAll("button")).toHaveLength(0)
    expect([...container.querySelectorAll("h2")].at(-1)!.textContent).toBe("Periodos anteriores")
    expect(container.textContent).toContain("No hay periodos anteriores")
    expect(container.querySelector("table, #processes-search")).toBeNull()
    const requests = setupChecklistState.openRequests.value
    fireEvent.click(periodDialog(container))
    await flush()
    expect(periodDialog(container).getAttribute("data-open")).toBe("true")
    expect(setupChecklistState.openRequests.value).toBe(requests)
    unmount()
  })

  it("con varios finalizados, la tarjeta lleva el más reciente y lo reabre mientras dure su periodo; los demás quedan en la tabla", async () => {
    vi.setSystemTime(new Date("2026-12-22T12:00:00"))
    finished()
    const { container, getByRole, unmount } = mountPage()
    await flush()
    const card = getByRole("region", { name: "Último proceso de sílabos" })

    expect(card.querySelector("time")?.getAttribute("dateTime")).toBe("2026-10-01")
    expect([...container.querySelectorAll("tbody tr td:first-child button")].map((cell) => cell.getAttribute("aria-label"))).toEqual(["Abril-Agosto 2026"])
    expect([...card.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Reabrir"])
    fireEvent.click(getByRole("button", { name: "Reabrir" }))
    await flush()
    expect(getByRole("dialog").textContent).toContain("Reabrir")
    unmount()
  })

  it("el filtro de estado llama «Finalizados» a los periodos académicos cerrados", async () => {
    stubs.inlineSelect = true
    finished()
    const { container, unmount } = mountPage()
    await flush()

    expect(container.querySelector('[data-option][data-value="cerrado"]')!.textContent).toBe("Finalizados")
    expect([...container.querySelectorAll("[data-option]")].map((option) => option.textContent)).not.toContain("Cerrados")
    unmount()
  })

  it("al prorrogar un periodo académico finalizado avisa con el mensaje del servidor y vuelve a cargar la lista", async () => {
    stubs.stubOptions = true
    finished()
    const { container, unmount } = mountPage()
    await flush()

    fireEvent.click(container.querySelector("tbody tr")!)
    await flush()
    await act(async () => {
      stubs.rowChanged?.("Plazo prorrogado. El periodo académico se volvió a abrir.")
    })
    await flush()

    expect(toast.success).toHaveBeenCalledWith("Plazo prorrogado. El periodo académico se volvió a abrir.")
    expect(api.getProcesses).toHaveBeenCalledTimes(2)
    unmount()
  })

  it("la columna del periodo muestra solo las fechas con la flecha, y el nombre queda como etiqueta del botón", async () => {
    api.getSession.mockResolvedValue({ active_role: { code: "administrador" } })
    api.getAcademicGovernance.mockResolvedValue({ lock_reason: null, catalogs: { faculties: [], careers: [], periods: [{ ...period("p1", "Enero-Mayo 2027", null), starts_on: "2027-01-04", ends_on: "2027-05-28" }] }, options: {} })
    api.getProcesses.mockResolvedValue({ processes: [], template: null, periods: [], active_process: null })
    const { container, unmount } = mountPage()
    await flush()
    const cell = container.querySelector("tbody tr td:first-child button")!

    expect(cell.textContent).toMatch(/^\d{1,2} \w+\.? 2027 → \d{1,2} \w+\.? 2027$/)
    expect(cell.textContent).not.toContain("Enero-Mayo")
    expect(cell.getAttribute("aria-label")).toBe("Enero-Mayo 2027")
    unmount()
  })
})
