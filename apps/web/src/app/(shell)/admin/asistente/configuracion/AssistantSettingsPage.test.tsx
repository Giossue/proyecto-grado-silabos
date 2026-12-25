import { fireEvent, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_INSTRUCTIONS } from "@silabos/shared/lib/assistantInstructions"
import { ApiError } from "@/api/client"
import { getSystemSettings, updateSystemSettings, type SystemSettings } from "@/api/systemSettings"
import AssistantSettingsPage from "./AssistantSettingsPage"
import { toast } from "@/lib/toast"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/systemSettings", () => ({ getSystemSettings: vi.fn(), updateSystemSettings: vi.fn(), testSystemConnection: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const settings = (): SystemSettings => ({
  notifications: { emails: { value: true, source: "entorno" }, digest_time: { value: "08:00", source: "entorno" } },
  library: { driver: { value: "koha", source: "pantalla" }, base_url: { value: "http://biblioteca.ueb.edu.ec", source: "pantalla" } },
  teacher_assistant: { enabled: { value: false, source: "entorno" }, trusted_sites: { value: [], source: "entorno" }, provider: { value: "deepseek", source: "entorno", available: ["deepseek", "gemini"] } },
})

const button = (text: string): HTMLButtonElement | undefined => [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === text)
const row = (title: string): HTMLElement => screen.getByRole("region", { name: title })
const click = async (element: Element): Promise<void> => {
  fireEvent.click(element)
  await flush()
}
const save = (): Promise<void> => click(button("Guardar cambios")!)
const bar = (): HTMLElement | null => document.body.querySelector<HTMLElement>("[data-save-bar]")
const stored = (assistant: Partial<SystemSettings["teacher_assistant"]>): SystemSettings => ({ ...settings(), teacher_assistant: { ...settings().teacher_assistant, ...assistant } })
const choose = async (id: string, option: string): Promise<void> => {
  fireEvent.keyDown(document.body.querySelector(`#${id}`)!, { key: "Enter" })
  await flush()
  fireEvent.keyDown([...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === option)!, { key: "Enter" })
  await flush()
}
const choices = (): (string | null)[] => ["provider", "model", "reasoning"].map((name) => document.body.querySelector(`#settings-assistant-${name}`)!.textContent)
const sites = (): string[] => [...document.body.querySelectorAll('[data-slot="trusted-site"]')].map((item) => item.querySelector("span")?.textContent ?? "")
const setInput = async (id: string, value: string): Promise<void> => {
  fireEvent.change(document.body.querySelector<HTMLInputElement>(`#${id}`)!, { target: { value } })
  await flush()
}
const openPart = (key: string): Promise<void> => click(document.body.querySelector(`[data-instruction-part="${key}"]`)!)
const text = (key: string): HTMLTextAreaElement => document.body.querySelector<HTMLTextAreaElement>(`#settings-instruction-${key}`)!
const partsOf = (title: string): (string | null)[] => [...row(title).querySelectorAll("[data-instruction-part]")].map((item) => item.textContent)
const mount = async (): Promise<void> => {
  renderWithProviders(<AssistantSettingsPage />)
  await flush()
}

describe("Asistente IA › Configuración", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    navigation.reset("/admin/asistente/configuracion")
    vi.mocked(getSystemSettings).mockResolvedValue(settings())
    vi.mocked(updateSystemSettings).mockResolvedValue(settings())
  })

  it("mientras carga guarda el sitio de cada ajuste, y si falla deja intentarlo otra vez", async () => {
    vi.mocked(getSystemSettings).mockRejectedValueOnce(new Error("sin red"))
    renderWithProviders(<AssistantSettingsPage />)
    expect(document.body.querySelector("h1")!.textContent).toBe("Configuración del asistente")
    expect(document.body.querySelectorAll('[data-skeleton="settings-assistant-row"]')).toHaveLength(5)
    await flush()
    expect(document.body.textContent).toContain("No se pudo cargar la configuración del asistente")

    await click(button("Reintentar")!)
    expect(row("Asistente del docente")).toBeTruthy()
  })

  it("todo está en una sola página, sin pestañas, diagrama ni ventanas", async () => {
    await mount()

    expect([...document.body.querySelectorAll<HTMLElement>("[data-settings-row]")].map((item) => item.dataset.settingsRow)).toEqual(["Asistente del docente", "Modelo de IA", "Páginas confiables", "Instrucciones", "Lectura de documentos"])
    expect(screen.queryByRole("tab")).toBeNull()
    expect(document.body.querySelector(".react-flow, [role=dialog]")).toBeNull()
    expect(partsOf("Instrucciones")).toEqual(["Rol y objetivo", "Contexto", "Cómo trabajar", "Qué recomendar", "Límites y seguridad", "Formato de la respuesta", "Ejemplos"])
    expect(partsOf("Lectura de documentos")).toEqual(["Datos por extraer", "Tablas por extraer", "Contenido excluido"])
    expect(document.body.querySelector("textarea")).toBeNull()
    expect(bar()).toBeNull()
  })

  it("el asistente empieza apagado; al activarlo sale la barra para guardar, sin contraseña", async () => {
    vi.mocked(updateSystemSettings).mockResolvedValue(stored({ enabled: { value: true, source: "pantalla" } }))
    await mount()
    const toggle = document.body.querySelector<HTMLButtonElement>("#settings-teacher-assistant")!
    expect(toggle.getAttribute("role")).toBe("switch")
    expect(toggle.getAttribute("aria-checked")).toBe("false")

    await click(toggle)
    expect(bar()!.textContent).toContain("Hay cambios sin guardar")
    expect(document.body.querySelector('input[type="password"]')).toBeNull()
    expect(updateSystemSettings).not.toHaveBeenCalled()
    await save()

    expect(updateSystemSettings).toHaveBeenCalledTimes(1)
    expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", { enabled: true })
    expect(toast.success).toHaveBeenCalledWith("Ajustes guardados")
    expect(toggle.getAttribute("aria-checked")).toBe("true")
    expect(bar()).toBeNull()
  })

  it("«Descartar» vuelve a lo guardado, y dejar todo como estaba también quita la barra", async () => {
    await mount()
    const toggle = document.body.querySelector("#settings-teacher-assistant")!
    await click(toggle)
    await setInput("settings-trusted-site", "localhost")
    await click(button("Agregar")!)
    await click(button("Descartar")!)
    expect(toggle.getAttribute("aria-checked")).toBe("false")
    expect(document.body.querySelector<HTMLInputElement>("#settings-trusted-site")!.value).toBe("")
    expect(document.body.querySelector('[data-slot="field-error"]')).toBeNull()
    expect(bar()).toBeNull()

    await click(toggle)
    await click(toggle)
    expect(bar()).toBeNull()
    expect(updateSystemSettings).not.toHaveBeenCalled()
  })

  it("al salir con cambios pide confirmar, y sin cambios no", async () => {
    await mount()
    const link = document.createElement("a")
    link.href = "/admin/usuarios"
    link.addEventListener("click", (event) => event.preventDefault())
    document.body.append(link)
    await click(link)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()

    await click(document.body.querySelector("#settings-teacher-assistant")!)
    await click(link)
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.textContent).toContain("Los ajustes del asistente no se guardaron. Si sale, los perderá")
    await click(within(dialog).getByRole("button", { name: "Salir y descartar cambios" }))
    expect(navigation.push).toHaveBeenCalledWith("/admin/usuarios")
    link.remove()
  })

  it("elige la IA, su modelo y su razonamiento, y los guarda juntos", async () => {
    vi.mocked(updateSystemSettings).mockResolvedValue(stored({ provider: { value: "gemini", source: "pantalla", available: ["deepseek", "gemini"] }, model: { value: "gemini-4-neon", source: "pantalla" }, reasoning: { value: "high", source: "pantalla" } }))
    await mount()
    const model = row("Modelo de IA")
    expect([...model.querySelectorAll("label")].map((label) => label.textContent)).toEqual(["IA", "Modelo", "Razonamiento"])
    expect(choices()).toEqual(["DeepSeek", "V4 Pro", "Alto"])
    expect(model.textContent).not.toMatch(/URL|https?:/)
    expect(model.textContent).toContain("Los documentos se procesan siempre con Flash")
    expect(row("Lectura de documentos").textContent).toContain("Información que DeepSeek Flash extrae")
    expect(row("Páginas confiables").textContent).toContain("Solo busca en estas páginas y sus subdominios")
    await choose("settings-assistant-model", "Flash")
    expect(model.textContent).not.toContain("Los documentos se procesan")

    await choose("settings-assistant-provider", "Gemini")
    expect(choices()).toEqual(["Gemini", "Helium", "Bajo"])
    await choose("settings-assistant-model", "Neon")
    await choose("settings-assistant-reasoning", "Alto")
    expect(row("Lectura de documentos").textContent).toContain("Información que Gemini Neon extrae")
    expect(row("Páginas confiables").textContent).toContain("Con Gemini el asistente no busca en internet")

    await save()
    expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", { enabled: false, provider: "gemini", model: "gemini-4-neon", reasoning: "high" })
    expect(choices()).toEqual(["Gemini", "Neon", "Alto"])
    expect(bar()).toBeNull()
  })

  it("solo ofrece los niveles que acepta el modelo, y al cambiar de modelo conserva el elegido si también lo acepta", async () => {
    vi.mocked(getSystemSettings).mockResolvedValue(stored({ provider: { value: "gemini", source: "pantalla", available: ["deepseek", "gemini"] }, model: { value: "gemini-helium", source: "pantalla" }, reasoning: { value: "minimal", source: "pantalla" } }))
    await mount()
    const levels = async (): Promise<(string | null)[]> => {
      fireEvent.keyDown(document.body.querySelector("#settings-assistant-reasoning")!, { key: "Enter" })
      await flush()
      const names = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].map((item) => item.textContent)
      fireEvent.keyDown(document.body.querySelector('[role="listbox"]')!, { key: "Escape" })
      await flush()
      return names
    }

    expect(choices()[2]).toBe("Mínimo")
    expect(await levels()).toEqual(["Mínimo", "Bajo", "Medio", "Alto", "Muy alto"])
    await choose("settings-assistant-model", "Neon")
    expect(choices()[2]).toBe("Bajo")
    expect(await levels()).toEqual(["Bajo", "Medio", "Alto", "Muy alto"])
    await choose("settings-assistant-reasoning", "Muy alto")
    await choose("settings-assistant-model", "Helium")
    expect(choices()[2]).toBe("Muy alto")
    await choose("settings-assistant-provider", "DeepSeek")
    expect(choices()[2]).toBe("Alto")
    expect(await levels()).toEqual(["Sin razonar", "Bajo", "Alto", "Máximo"])
  })

  it("una IA sin clave en el servidor sale apagada y lo dice", async () => {
    vi.mocked(getSystemSettings).mockResolvedValue(stored({ provider: { value: "deepseek", source: "entorno", available: ["deepseek"] } }))
    await mount()
    expect(document.body.textContent).toContain("Falta la clave en el servidor: Gemini")
    fireEvent.keyDown(document.body.querySelector("#settings-assistant-provider")!, { key: "Enter" })
    await flush()
    expect([...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "Gemini")!.getAttribute("aria-disabled")).toBe("true")
  })

  it("las páginas confiables se agregan, se quitan y se guardan, también la que quedó escrita sin agregar", async () => {
    vi.mocked(getSystemSettings).mockResolvedValue(stored({ enabled: { value: true, source: "pantalla" }, trusted_sites: { value: ["scielo.org"], source: "pantalla" } }))
    await mount()
    expect(sites()).toEqual(["scielo.org"])

    await setInput("settings-trusted-site", "https://www.Redalyc.org/revistas?id=1")
    await click(button("Agregar")!)
    expect(sites()).toEqual(["scielo.org", "redalyc.org"])
    expect(document.body.querySelector<HTMLInputElement>("#settings-trusted-site")!.value).toBe("")

    await setInput("settings-trusted-site", "repositorio.ueb.edu.ec")
    fireEvent.keyDown(document.body.querySelector("#settings-trusted-site")!, { key: "Enter" })
    await flush()
    await click(document.body.querySelector('button[aria-label="Quitar scielo.org"]')!)
    expect(sites()).toEqual(["redalyc.org", "repositorio.ueb.edu.ec"])
    expect(updateSystemSettings).not.toHaveBeenCalled()

    await setInput("settings-trusted-site", "dialnet.unirioja.es")
    await save()
    expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", { enabled: true, trusted_sites: ["redalyc.org", "repositorio.ueb.edu.ec", "dialnet.unirioja.es"] })
  })

  it("sin páginas lo dice, y una dirección no válida, repetida o de más se marca sin agregarla ni guardar", async () => {
    await mount()
    const input = (): HTMLInputElement => document.body.querySelector<HTMLInputElement>("#settings-trusted-site")!
    const add = async (value: string): Promise<void> => {
      await setInput("settings-trusted-site", value)
      await click(button("Agregar")!)
    }

    expect(document.body.textContent).toContain("Sin páginas, no busca en internet")
    await add("localhost")
    expect(document.body.textContent).toContain("Escriba una dirección válida (ejemplo: scielo.org)")
    expect(input().getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(input())
    await save()
    expect(updateSystemSettings).not.toHaveBeenCalled()
    expect(sites()).toEqual([])

    await add("scielo.org")
    expect(input().getAttribute("aria-invalid")).toBeNull()
    await add("www.SCIELO.org")
    expect(document.body.textContent).toContain("Esa página ya está en la lista")
    expect(sites()).toEqual(["scielo.org"])

    for (let index = 1; index < 30; index += 1) await add(`sitio${index}.org`)
    expect(sites()).toHaveLength(30)
    await add("redalyc.org")
    expect(document.body.textContent).toContain("Puede guardar hasta 30 páginas")
    expect(sites()).toHaveLength(30)
  })

  it("cada instrucción se abre en su sitio, dice si está modificada y se restaura al original", async () => {
    const formato = "Responda en una línea."
    vi.mocked(getSystemSettings).mockResolvedValue(stored({ instructions: { value: { ...DEFAULT_INSTRUCTIONS, formato }, source: "pantalla" } }))
    await mount()
    expect(partsOf("Instrucciones")).toContain("Formato de la respuestaModificada")

    await openPart("rol")
    expect(document.body.querySelectorAll("textarea")).toHaveLength(1)
    expect(text("rol").value).toBe(DEFAULT_INSTRUCTIONS.rol)
    expect(document.body.textContent).toContain("Quién es el asistente, a quién ayuda y qué no hace")
    expect(button("Restaurar el original")!.disabled).toBe(true)
    await setInput("settings-instruction-rol", "Eres un tutor de la UEB.")

    await openPart("formato")
    expect(text("formato").value).toBe(formato)
    await click(button("Restaurar el original")!)
    expect(text("formato").value).toBe(DEFAULT_INSTRUCTIONS.formato)
    expect(partsOf("Instrucciones")).toEqual(expect.arrayContaining(["Rol y objetivoModificada", "Formato de la respuesta"]))

    await openPart("ficha_tablas")
    expect(row("Lectura de documentos").textContent).toContain("Se aplica a los documentos nuevos")
    await setInput("settings-instruction-ficha_tablas", "")
    await save()
    expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", { enabled: false, instructions: { ...DEFAULT_INSTRUCTIONS, rol: "Eres un tutor de la UEB.", ficha_tablas: "" } })
  })

  it("si el servidor rechaza algo, lo dice junto a su ajuste y no se pierde lo escrito", async () => {
    await mount()
    const errors = (title: string): (string | null)[] => [...row(title).querySelectorAll('[data-slot="field-error"]')].map((item) => item.textContent)
    const reject = async (failure: Record<string, string[]>): Promise<void> => {
      vi.mocked(updateSystemSettings).mockRejectedValueOnce(new ApiError("Datos inválidos", 422, failure))
      await save()
    }
    await openPart("rol")
    await setInput("settings-instruction-rol", "Eres un tutor.")

    await reject({ reasoning: ["El campo razonamiento seleccionado no es válido."] })
    expect(errors("Modelo de IA")).toEqual(["El campo razonamiento seleccionado no es válido"])
    await reject({ trusted_sites: ["La página 2 no es una dirección válida (ejemplo: scielo.org)."] })
    expect(errors("Páginas confiables")).toEqual(["La página 2 no es una dirección válida (ejemplo: scielo.org)"])
    await reject({ instructions: ["«Rol y objetivo» admite hasta 12000 caracteres."] })
    expect([errors("Instrucciones"), errors("Lectura de documentos")]).toEqual([["«Rol y objetivo» admite hasta 12000 caracteres"], []])
    await reject({ instructions: ["«Tablas por extraer» admite hasta 12000 caracteres."] })
    expect([errors("Instrucciones"), errors("Lectura de documentos")]).toEqual([[], ["«Tablas por extraer» admite hasta 12000 caracteres"]])
    await reject({ enabled: ["Vuelva a intentarlo."] })
    expect(within(bar()!).getByRole("alert").textContent).toContain("Vuelva a intentarlo")
    expect(text("rol").value).toBe("Eres un tutor.")
  })
})
