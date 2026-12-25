import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SetupChecklist } from "@/components/domain/SetupChecklist"
import { toast } from "@/lib/toast"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

const checklist = vi.hoisted(() => ({ stepDone: false, openRequests: 0, role: "administrador", started: false }))

vi.mock("next/navigation", async () => await import("@/test/nextNavigation"))
vi.mock("@/state/session", async (importOriginal) => ({ ...(await importOriginal<object>()), useSession: () => ({ session: { user: { id: "u1" }, active_role: { id: "r1", code: checklist.role } } }) }))
vi.mock("@/state/setupChecklist", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSetupChecklist: () => {
    const steps = [{ key: "malla", label: "Armar la malla", hint: "", done: checklist.stepDone }]
    if (checklist.role === "coordinador") {
      return { setup: { title: checklist.started ? "Pendientes" : "Antes de empezar", started: checklist.started, steps }, steps, start: null, openRequests: checklist.openRequests }
    }
    const start = { key: "process", label: "Abrir", hint: "Complete la plantilla para abrir el proceso de sílabos.", done: false, action: null }
    return { setup: { title: "Antes de empezar", started: false, steps: [...steps, start] }, steps, start, openRequests: checklist.openRequests }
  },
}))

const card = () => document.querySelector(".driver-checklist.setup-checklist")
const button = () => document.querySelector<HTMLButtonElement>("button[data-setup-checklist]")
const dot = () => button()?.querySelector('[data-slot="badge"]') ?? null
const panelOpen = () => document.querySelector<HTMLElement>(".setup-checklist .driver-checklist-panel")?.hidden === false

const mount = async () => {
  navigation.reset("/coordinacion/revision/cola")
  const view = renderWithProviders(<SetupChecklist />)
  await flush()
  return view
}

beforeEach(() => {
  checklist.stepDone = false
  checklist.openRequests = 0
  checklist.role = "administrador"
  checklist.started = false
})

afterEach(() => {
  document.body.innerHTML = ""
  localStorage.clear()
  vi.restoreAllMocks()
})

describe("SetupChecklist", () => {
  it("nombra en español el botón que cierra la lista", async () => {
    const view = await mount()

    expect(document.querySelector(".driver-checklist-close-btn")?.getAttribute("aria-label")).toBe("Cerrar la lista")
    view.unmount()
  })

  it("anuncia en español los pasos cumplidos", async () => {
    checklist.stepDone = true
    const view = await mount()
    button()!.click()
    await flush()

    expect(card()?.textContent).toContain("(completado)")
    expect(card()?.textContent).not.toContain("(done)")
    view.unmount()
  })

  it("es un botón de la barra superior con punto rojo mientras hay pasos pendientes, como Notificaciones", async () => {
    localStorage.setItem("silabos:lista-vista", JSON.stringify(["undefined:undefined"]))
    const view = await mount()
    expect(button()?.getAttribute("aria-label")).toBe("Antes de empezar: hay pasos sin completar")
    expect(dot()).not.toBeNull()
    expect(document.querySelector(".driver-checklist-launcher")).toBeNull()
    expect(panelOpen()).toBe(false)

    button()!.click()
    await flush()
    expect(panelOpen()).toBe(true)
    button()!.click()
    await flush()
    expect(panelOpen()).toBe(false)
    view.unmount()
  })

  it("al completar el último paso el botón sigue, sin el punto rojo", async () => {
    const view = await mount()
    expect(dot()).not.toBeNull()

    checklist.stepDone = true
    view.rerender(<SetupChecklist />)
    await flush()

    expect(button()).not.toBeNull()
    expect(button()?.getAttribute("aria-label")).toBe("Antes de empezar")
    expect(dot()).toBeNull()
    view.unmount()
  })

  it("con todos los pasos completos no se abre sola", async () => {
    checklist.stepDone = true
    const view = await mount()

    expect(panelOpen()).toBe(false)
    view.unmount()
  })

  it("con pasos pendientes, pedir abrirla despliega la lista", async () => {
    localStorage.setItem("silabos:lista-vista", JSON.stringify(["undefined:undefined"]))
    const info = vi.spyOn(toast, "info")
    const view = await mount()
    const panel = () => document.querySelector<HTMLElement>(".setup-checklist .driver-checklist-panel")
    expect(panel()?.hidden ?? true).toBe(true)

    checklist.openRequests = 1
    view.rerender(<SetupChecklist />)
    await flush()

    expect(panel()?.hidden).toBe(false)
    expect(info).not.toHaveBeenCalled()
    view.unmount()
  })

  it("con los pasos completos, pedir abrirla avisa por qué aún no se puede abrir el periodo", async () => {
    checklist.stepDone = true
    const info = vi.spyOn(toast, "info")
    const view = await mount()

    checklist.openRequests = 1
    view.rerender(<SetupChecklist />)
    await flush()

    expect(info).toHaveBeenCalledExactlyOnceWith("Complete la plantilla para abrir el proceso de sílabos.")
    expect(panelOpen()).toBe(false)
    view.unmount()
  })

  it("al volver a montarse no repite el aviso de una petición anterior", async () => {
    checklist.stepDone = true
    checklist.openRequests = 1
    const info = vi.spyOn(toast, "info")
    const view = await mount()

    expect(info).not.toHaveBeenCalled()
    view.unmount()
  })

  it("para Coordinación no hay paso de abrir: se llama «Antes de empezar» hasta que Administración abre el proceso y luego «Pendientes»", async () => {
    checklist.role = "coordinador"
    const before = await mount()
    expect(card()?.textContent).toContain("Antes de empezar")
    expect(card()?.textContent).toContain("Configuración de la carrera previa al proceso de sílabos")
    expect(card()?.textContent).not.toContain("Abrir")
    before.unmount()

    checklist.started = true
    const after = await mount()
    expect(card()?.textContent).toContain("Pendientes")
    expect(card()?.textContent).not.toContain("Antes de empezar")
    expect(card()?.textContent).toContain("Configuración de la carrera para el proceso en curso")
    after.unmount()
  })

  it("para Administración dice que son los requisitos para abrir, también cuando ya se llama «Pendientes»", async () => {
    for (const started of [false, true]) {
      checklist.started = started
      const view = await mount()
      expect(card()?.textContent).toContain("Requisitos para abrir el proceso de sílabos")
      view.unmount()
    }
  })
})
