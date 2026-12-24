import { fireEvent, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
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

const button = (text: string): HTMLButtonElement[] =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].filter((item) => item.textContent?.trim() === text)
const flowNode = (title: string): HTMLButtonElement => [...document.body.querySelectorAll<HTMLButtonElement>("button[data-flow-node]")].find((item) => item.textContent?.startsWith(title))!
const openNode = async (title: string): Promise<void> => {
  fireEvent.click(flowNode(title))
  await flush()
}
const dialog = (): HTMLElement | null => document.body.querySelector<HTMLElement>('[role="dialog"]')
const dialogTitle = (): string | null | undefined => dialog()?.querySelector('[data-slot="dialog-title"]')?.textContent?.trim()
const saveDialog = async (): Promise<void> => {
  fireEvent.click([...dialog()!.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === "Guardar")!)
  await flush()
}
const stored = (assistant: Partial<SystemSettings["teacher_assistant"]>): SystemSettings => ({ ...settings(), teacher_assistant: { ...settings().teacher_assistant, ...assistant } })
const choose = async (id: string, option: string): Promise<void> => {
  fireEvent.keyDown(document.body.querySelector(`#${id}`)!, { key: "Enter" })
  await flush()
  fireEvent.keyDown([...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === option)!, { key: "Enter" })
  await flush()
}
const sites = (): string[] => [...document.body.querySelectorAll('[data-slot="trusted-site"]')].map((item) => item.querySelector("span")?.textContent ?? "")
const setInput = async (id: string, value: string): Promise<void> => {
  fireEvent.change(document.body.querySelector<HTMLInputElement>(`#${id}`)!, { target: { value } })
  await flush()
}

describe("Asistente IA › Configuración", () => {
  afterEach(() => document.head.querySelectorAll("style[data-exit]").forEach((style) => style.remove()))
  beforeEach(() => {
    vi.resetAllMocks()
    navigation.reset("/admin/asistente/configuracion")
    vi.mocked(getSystemSettings).mockResolvedValue(settings())
    vi.mocked(updateSystemSettings).mockResolvedValue(settings())
  })

  it("mientras carga guarda el sitio del dibujo, y si falla deja intentarlo otra vez", async () => {
    vi.mocked(getSystemSettings).mockRejectedValueOnce(new Error("sin red"))
    renderWithProviders(<AssistantSettingsPage />)
    expect(document.body.querySelector("h1")!.textContent).toBe("Configuración del asistente")
    expect(document.body.querySelector('[data-skeleton="settings-assistant-flow"]')).not.toBeNull()
    await flush()
    expect(document.body.textContent).toContain("No se pudo cargar la configuración del asistente")

    fireEvent.click(button("Reintentar")[0]!)
    await flush()
    expect(flowNode("Asistente")).toBeDefined()
  })

  it("el asistente del docente empieza apagado y se activa en su ventana, sin contraseña", async () => {
    vi.mocked(updateSystemSettings).mockResolvedValue(stored({ enabled: { value: true, source: "pantalla" } }))
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    expect(flowNode("Asistente").textContent).toBe("AsistenteApagado")

    await openNode("Asistente")
    const toggle = document.body.querySelector<HTMLButtonElement>("#settings-teacher-assistant")!
    expect(dialogTitle()).toBe("Asistente del docente")
    expect(toggle.getAttribute("role")).toBe("switch")
    expect(toggle.getAttribute("aria-checked")).toBe("false")
    expect(document.body.querySelector('label[for="settings-teacher-assistant"]')!.textContent).toBe("Activar el asistente del docente")
    expect(dialog()!.querySelector('input[type="password"]')).toBeNull()

    fireEvent.click(toggle)
    await flush()
    await saveDialog()
    expect(updateSystemSettings).toHaveBeenCalledTimes(1)
    expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", { enabled: true })
    expect(toast.success).toHaveBeenCalledWith("Ajustes guardados")
    expect(dialog()).toBeNull()
    expect(flowNode("Asistente").textContent).toBe("AsistenteActivado")
  })

  it("«Cancelar» cierra la ventana sin guardar, y «Guardar» sin cambios no llama al servidor", async () => {
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    await openNode("Asistente")
    fireEvent.click(document.body.querySelector("#settings-teacher-assistant")!)
    await flush()
    fireEvent.click(button("Cancelar")[0]!)
    await flush()
    expect(dialog()).toBeNull()

    await openNode("Asistente")
    expect(document.body.querySelector("#settings-teacher-assistant")!.getAttribute("aria-checked")).toBe("false")
    await saveDialog()
    expect(dialog()).toBeNull()
    expect(updateSystemSettings).not.toHaveBeenCalled()
  })

  it("«Modelo de IA» elige la IA, su modelo y su razonamiento, y el diagrama lo muestra al guardar", async () => {
    vi.mocked(updateSystemSettings).mockResolvedValue(stored({ provider: { value: "gemini", source: "pantalla", available: ["deepseek", "gemini"] }, model: { value: "gemini-4-neon", source: "pantalla" }, reasoning: { value: "high", source: "pantalla" } }))
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    expect(flowNode("Modelo de IA").textContent).toBe("Modelo de IADeepSeek V4 Pro")

    await openNode("Modelo de IA")
    const shown = (): (string | null)[] => ["provider", "model", "reasoning"].map((name) => document.body.querySelector(`#settings-assistant-${name}`)!.textContent)
    expect(dialogTitle()).toBe("Modelo de IA")
    expect(["provider", "model", "reasoning"].map((name) => document.body.querySelector(`label[for="settings-assistant-${name}"]`)!.textContent)).toEqual(["IA", "Modelo", "Razonamiento"])
    expect(shown()).toEqual(["DeepSeek", "V4 Pro", "Alto"])
    expect(document.body.textContent).not.toContain("Sin clave")
    expect(dialog()!.textContent).not.toMatch(/URL|https?:/)
    expect(dialog()!.textContent).toContain("Los documentos se procesan siempre con Flash")
    await choose("settings-assistant-model", "Flash")
    expect(dialog()!.textContent).not.toContain("Los documentos se procesan")

    await choose("settings-assistant-provider", "Gemini")
    expect(shown()).toEqual(["Gemini", "Helium", "Bajo"])
    expect(dialog()!.textContent).not.toContain("Los documentos se procesan")
    await choose("settings-assistant-model", "Neon")
    await choose("settings-assistant-reasoning", "Alto")
    expect(shown()).toEqual(["Gemini", "Neon", "Alto"])

    await saveDialog()
    expect(updateSystemSettings).toHaveBeenCalledTimes(1)
    expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", { enabled: false, provider: "gemini", model: "gemini-4-neon", reasoning: "high" })
    expect(flowNode("Modelo de IA").textContent).toBe("Modelo de IAGemini Neon")
    expect(flowNode("Internet").textContent).toBe("InternetNo con Gemini")
    await openNode("Internet")
    expect(document.body.textContent).toContain("Con Gemini el asistente no busca en internet")
  })

  it("solo ofrece los niveles que acepta el modelo, y al cambiar de modelo conserva el elegido si también lo acepta", async () => {
    vi.mocked(getSystemSettings).mockResolvedValue(stored({ provider: { value: "gemini", source: "pantalla", available: ["deepseek", "gemini"] }, model: { value: "gemini-helium", source: "pantalla" }, reasoning: { value: "minimal", source: "pantalla" } }))
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    await openNode("Modelo de IA")
    const reasoning = (): HTMLElement => document.body.querySelector<HTMLElement>("#settings-assistant-reasoning")!
    const levels = async (): Promise<(string | null)[]> => {
      fireEvent.keyDown(reasoning(), { key: "Enter" })
      await flush()
      const names = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].map((item) => item.textContent)
      fireEvent.keyDown(document.body.querySelector('[role="listbox"]')!, { key: "Escape" })
      await flush()
      return names
    }

    expect(reasoning().textContent).toBe("Mínimo")
    expect(await levels()).toEqual(["Mínimo", "Bajo", "Medio", "Alto", "Muy alto"])
    await choose("settings-assistant-model", "Neon")
    expect(reasoning().textContent).toBe("Bajo")
    expect(await levels()).toEqual(["Bajo", "Medio", "Alto", "Muy alto"])
    await choose("settings-assistant-reasoning", "Muy alto")
    await choose("settings-assistant-model", "Helium")
    expect(reasoning().textContent).toBe("Muy alto")
    await choose("settings-assistant-provider", "DeepSeek")
    expect(reasoning().textContent).toBe("Alto")
    expect(await levels()).toEqual(["Sin razonar", "Bajo", "Alto", "Máximo"])
  })

  it("muestra bajo cada desplegable el error que devuelve el servidor", async () => {
    vi.mocked(updateSystemSettings).mockRejectedValueOnce(new ApiError("Datos inválidos", 422, { reasoning: ["El campo razonamiento seleccionado no es válido."] }))
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    await openNode("Modelo de IA")
    await choose("settings-assistant-reasoning", "Máximo")
    await saveDialog()

    expect(document.body.querySelector("#settings-assistant-reasoning")!.closest('[data-slot="field"]')!.querySelector('[data-slot="field-error"]')!.textContent).toBe("El campo razonamiento seleccionado no es válido")
    expect(dialog()!.querySelectorAll('[data-slot="field-error"]')).toHaveLength(1)
  })

  it("el diagrama muestra todo el recorrido y solo se pulsa lo que se configura", async () => {
    renderWithProviders(<AssistantSettingsPage />)
    await flush()

    const nodes = [...document.body.querySelectorAll<HTMLElement>("[data-flow-node]")]
    expect(nodes.map((item) => item.dataset.flowNode).sort()).toEqual(["asistente", "documentos", "fuentes", "instrucciones", "internet", "malla", "modelo", "pregunta", "respuesta", "silabo"])
    expect(nodes.filter((item) => ["silabo", "malla", "documentos"].includes(item.dataset.flowNode!)).map((item) => item.textContent)).toEqual(["SílaboCampos y revisiones", "MallaCiclos y requisitos", "DocumentosDe apoyo"])
    expect(nodes.filter((item) => item.tagName === "BUTTON").map((item) => item.dataset.flowNode).sort()).toEqual(["asistente", "instrucciones", "internet", "modelo"])
    expect(document.body.querySelector("[data-assistant-flow]")!.getAttribute("aria-label")).toBe("Cómo trabaja el asistente")
    expect(dialog()).toBeNull()

    expect(document.body.querySelectorAll(".react-flow__edge-path")).toHaveLength(9)
    await openNode("Internet")
    expect(dialogTitle()).toBe("Páginas confiables")
    expect(document.body.querySelectorAll(".react-flow__edge-path")).toHaveLength(9)
  })

  describe("la pestaña de los documentos", () => {
    const openTab = async (name: string): Promise<void> => {
      fireEvent.mouseDown(screen.getByRole("tab", { name }))
      await flush()
    }
    const texts = (): (string | null)[] => [...document.body.querySelectorAll<HTMLElement>("[data-flow-node]")].map((item) => item.textContent)

    it("tiene su propio dibujo en otra pestaña, que queda en la dirección", async () => {
      renderWithProviders(<AssistantSettingsPage />)
      await flush()
      expect(screen.getByRole("group", { name: "Cómo trabaja el asistente" })).toBeTruthy()

      await openTab("Documentos")
      expect(window.location.search).toBe("?flujo=documentos")
      expect(screen.queryByRole("group", { name: "Cómo trabaja el asistente" })).toBeNull()
      expect(screen.getByRole("group", { name: "Flujo de lectura de documentos" })).toBeTruthy()
      expect(texts()).toEqual(["PDFDe apoyo", "LectorAl subir el archivo", "ChatDel docente", "Modelo de IADeepSeek Flash", "FichaContenido extraído", "InstruccionesOriginales", "ResumenTema y propósito", "DatosPágina de origen", "TablasCompletas", "SeccionesTítulos y páginas"])
      expect([...document.body.querySelectorAll<HTMLElement>("button[data-flow-node]")].map((item) => item.dataset.flowNode)).toEqual(["lectura"])

      await openTab("Chat")
      expect(window.location.search).toBe("")
      expect(flowNode("Asistente")).toBeDefined()
    })

    it("sus instrucciones se cambian ahí, aparte de las del chat, y sin tablas lo dice el dibujo", async () => {
      navigation.reset("/admin/asistente/configuracion?flujo=documentos")
      vi.mocked(updateSystemSettings).mockResolvedValue(stored({ instructions: { value: { ...DEFAULT_INSTRUCTIONS, ficha_tablas: "" }, source: "pantalla" } }))
      renderWithProviders(<AssistantSettingsPage />)
      await flush()
      await openNode("Instrucciones")

      expect(dialogTitle()).toBe("Instrucciones del lector")
      expect(document.body.querySelector<HTMLTextAreaElement>("#settings-instruction-ficha_datos")!.value).toBe(DEFAULT_INSTRUCTIONS.ficha_datos)
      expect(dialog()!.textContent).toContain("Se aplica a los documentos nuevos")
      fireEvent.keyDown(document.body.querySelector("#settings-instruction-part")!, { key: "Enter" })
      await flush()
      expect([...document.body.querySelectorAll('[role="option"]')].map((item) => item.textContent)).toEqual(["1. Datos por extraer", "2. Tablas por extraer", "3. Contenido excluido"])
      fireEvent.keyDown(document.body.querySelectorAll('[role="option"]')[1]!, { key: "Enter" })
      await flush()
      await setInput("settings-instruction-ficha_tablas", "")
      await saveDialog()

      expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", { enabled: false, instructions: { ...DEFAULT_INSTRUCTIONS, ficha_tablas: "" } })
      expect(flowNode("Instrucciones").textContent).toBe("Instrucciones1 parte cambiada")
      expect(texts()).toContain("TablasOmitidas")
      await openTab("Chat")
      expect(flowNode("Instrucciones").textContent).toBe("InstruccionesOriginales")
    })

    it("con Gemini lee el modelo elegido, y sin su clave dice que falta", async () => {
      navigation.reset("/admin/asistente/configuracion?flujo=documentos")
      vi.mocked(getSystemSettings).mockResolvedValue(stored({ provider: { value: "gemini", source: "pantalla", available: ["deepseek"] }, model: { value: "gemini-4-neon", source: "pantalla" } }))
      renderWithProviders(<AssistantSettingsPage />)
      await flush()
      expect(texts()).toEqual(expect.arrayContaining(["LectorSin clave", "Modelo de IAGemini Neon"]))
    })
  })

  it("una IA sin clave en el servidor sale apagada y lo dice", async () => {
    vi.mocked(getSystemSettings).mockResolvedValue({ ...settings(), teacher_assistant: { ...settings().teacher_assistant, provider: { value: "deepseek", source: "entorno", available: ["deepseek"] } } })
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    await openNode("Modelo de IA")
    fireEvent.keyDown(document.body.querySelector("#settings-assistant-provider")!, { key: "Enter" })
    await flush()
    const gemini = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === "Gemini")!
    expect(gemini.getAttribute("aria-disabled")).toBe("true")
    expect(document.body.textContent).toContain("Falta la clave en el servidor: Gemini")
  })

  it("las páginas confiables se agregan, se quitan y se guardan, también la que quedó escrita sin agregar", async () => {
    vi.mocked(getSystemSettings).mockResolvedValue(stored({ enabled: { value: true, source: "pantalla" }, trusted_sites: { value: ["scielo.org"], source: "pantalla" } }))
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    expect(flowNode("Internet").textContent).toBe("Internet1 página")
    await openNode("Internet")
    expect(document.body.textContent).toContain("Solo busca en estas páginas y sus subdominios")
    expect(sites()).toEqual(["scielo.org"])

    await setInput("settings-trusted-site", "https://www.Redalyc.org/revistas?id=1")
    fireEvent.click(button("Agregar página")[0]!)
    await flush()
    expect(sites()).toEqual(["scielo.org", "redalyc.org"])
    expect(document.body.querySelector<HTMLInputElement>("#settings-trusted-site")!.value).toBe("")

    await setInput("settings-trusted-site", "repositorio.ueb.edu.ec")
    fireEvent.keyDown(document.body.querySelector("#settings-trusted-site")!, { key: "Enter" })
    await flush()
    fireEvent.click(document.body.querySelector<HTMLButtonElement>('button[aria-label="Quitar scielo.org"]')!)
    await flush()
    expect(sites()).toEqual(["redalyc.org", "repositorio.ueb.edu.ec"])

    await setInput("settings-trusted-site", "dialnet.unirioja.es")
    await saveDialog()
    expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", { enabled: true, trusted_sites: ["redalyc.org", "repositorio.ueb.edu.ec", "dialnet.unirioja.es"] })
    expect(toast.success).toHaveBeenCalledWith("Ajustes guardados")
  })

  it("sin páginas lo dice, y una dirección no válida, repetida o de más se marca sin agregarla", async () => {
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    await openNode("Internet")
    const input = (): HTMLInputElement => document.body.querySelector<HTMLInputElement>("#settings-trusted-site")!
    const add = async (value: string): Promise<void> => {
      await setInput("settings-trusted-site", value)
      fireEvent.click(button("Agregar página")[0]!)
      await flush()
    }

    expect(document.body.textContent).toContain("Sin páginas, no busca en internet")
    await add("localhost")
    expect(button("Agregar página")[0]!.disabled).toBe(false)
    expect(document.body.textContent).toContain("Escriba una dirección válida (ejemplo: scielo.org)")
    expect(input().getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(input())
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

  it("las instrucciones del asistente se editan por partes, se restauran al original y se guardan con el asistente", async () => {
    const formato = "Responda en una línea."
    vi.mocked(getSystemSettings).mockResolvedValue({
      ...settings(),
      teacher_assistant: { ...settings().teacher_assistant, instructions: { value: { ...DEFAULT_INSTRUCTIONS, formato }, source: "pantalla" } },
    })
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    expect(flowNode("Instrucciones").textContent).toBe("Instrucciones1 parte cambiada")
    await openNode("Instrucciones")

    const part = (clave: string): HTMLTextAreaElement => document.body.querySelector<HTMLTextAreaElement>(`#settings-instruction-${clave}`)!
    const restore = (): HTMLButtonElement => button("Restaurar el original")[0]!
    expect(dialogTitle()).toBe("Instrucciones del asistente")
    expect(document.body.querySelectorAll("textarea")).toHaveLength(1)
    expect(part("rol").getAttribute("aria-label")).toBe("Rol y objetivo")
    expect(document.body.textContent).toContain("Quién es el asistente, a quién ayuda y qué no hace")
    expect(part("rol").value).toBe(DEFAULT_INSTRUCTIONS.rol)
    expect(restore().disabled).toBe(true)

    fireEvent.keyDown(document.body.querySelector("#settings-instruction-part")!, { key: "Enter" })
    await flush()
    const options = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')]
    expect(options.map((item) => item.textContent)).toEqual([
      "1. Rol y objetivo",
      "2. Contexto",
      "3. Cómo trabajar",
      "4. Qué recomendar",
      "5. Límites y seguridad",
      "6. Formato de la respuesta (cambiada)",
      "7. Ejemplos",
    ])
    fireEvent.keyDown(options[5]!, { key: "Enter" })
    await flush()
    expect(part("formato").value).toBe(formato)
    fireEvent.click(restore())
    await flush()
    expect(part("formato").value).toBe(DEFAULT_INSTRUCTIONS.formato)
    expect(restore().disabled).toBe(true)

    await choose("settings-instruction-part", "1. Rol y objetivo")
    await setInput("settings-instruction-rol", "Eres un tutor de la UEB.")
    expect(restore().disabled).toBe(false)
    await choose("settings-instruction-part", "5. Límites y seguridad")
    await setInput("settings-instruction-limites", "")

    await saveDialog()
    expect(updateSystemSettings).toHaveBeenCalledWith("asistente-docente", {
      enabled: false,
      instructions: { ...DEFAULT_INSTRUCTIONS, rol: "Eres un tutor de la UEB.", limites: "" },
    })
  })

  it("si el servidor rechaza algo, la ventana sigue abierta y lo dice", async () => {
    vi.mocked(updateSystemSettings).mockRejectedValueOnce(new ApiError("Datos inválidos", 422, { instructions: ["«Rol y objetivo» admite hasta 12000 caracteres."] }))
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    await openNode("Instrucciones")
    await setInput("settings-instruction-rol", "Eres un tutor.")
    await saveDialog()

    expect(dialog()!.querySelector('[data-slot="field-error"]')!.textContent).toBe("«Rol y objetivo» admite hasta 12000 caracteres")
    expect(document.body.querySelector<HTMLTextAreaElement>("#settings-instruction-rol")!.value).toBe("Eres un tutor.")

    vi.mocked(updateSystemSettings).mockRejectedValueOnce(new ApiError("Datos inválidos", 422, { enabled: ["Vuelva a intentarlo."] }))
    await saveDialog()
    expect(dialog()!.querySelector('[role="alert"]')!.textContent).toContain("Vuelva a intentarlo")
  })

  it("muestra bajo la lista el error que devuelve el servidor", async () => {
    vi.mocked(updateSystemSettings).mockRejectedValueOnce(new ApiError("Datos inválidos", 422, { trusted_sites: ["La página 2 no es una dirección válida (ejemplo: scielo.org)."] }))
    renderWithProviders(<AssistantSettingsPage />)
    await flush()
    await openNode("Internet")
    await setInput("settings-trusted-site", "scielo.org")
    fireEvent.click(button("Agregar página")[0]!)
    await flush()
    await saveDialog()

    expect(document.body.querySelector('[data-slot="field-error"]')!.textContent).toBe("La página 2 no es una dirección válida (ejemplo: scielo.org)")
  })
})
