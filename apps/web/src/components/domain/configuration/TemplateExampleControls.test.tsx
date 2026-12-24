import { fireEvent, render, waitFor } from "@testing-library/react"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import type { TemplateExampleCase } from "@/api/template"
import { TemplateExampleControls } from "@/components/domain/configuration/TemplateExampleControls"
import { createWrapper } from "@/test/render"

const templateApi = vi.hoisted(() => ({ getTemplateExampleCases: vi.fn() }))
vi.mock("@/api/template", () => templateApi)

const CASES: TemplateExampleCase[] = [
  { clave: "practicas", nombre: "Prácticas", opciones: [{ valor: "Sí", etiqueta: "Si hay horas de prácticas (APE)" }, { valor: "No", etiqueta: "Si no hay horas de prácticas (APE)" }], por_omision: "Sí" },
  { clave: "modalidad", nombre: "Modalidad", opciones: [{ valor: "Presencial", etiqueta: "Presencial" }, { valor: "En línea", etiqueta: "En línea" }], por_omision: "Presencial" },
]

function Harness({ start = false, initial = {}, onCases = () => {} }: { start?: boolean; initial?: Record<string, string>; onCases?: (cases: Record<string, string>) => void }) {
  const [example, setExample] = useState(start)
  const [cases, setCases] = useState(initial)
  return (
    <TemplateExampleControls
      templateId="oficial"
      example={example}
      cases={cases}
      onExampleChange={setExample}
      onCasesChange={(next) => {
        onCases(next)
        setCases(next)
      }}
    />
  )
}

const show = (props: Parameters<typeof Harness>[0] = {}) => render(<Harness {...props} />, { wrapper: createWrapper() })
const tabs = (view: ReturnType<typeof show>) => [...view.container.querySelectorAll<HTMLElement>('[role="tab"]')]
const radios = (view: ReturnType<typeof show>, clave: string) => [...view.container.querySelectorAll<HTMLElement>(`[data-template-example-case="${clave}"] [role="radio"]`)]
const checked = (view: ReturnType<typeof show>, clave: string) => radios(view, clave).find((radio) => radio.getAttribute("aria-checked") === "true")?.textContent

beforeEach(() => {
  vi.clearAllMocks()
  templateApi.getTemplateExampleCases.mockResolvedValue({ casos: CASES })
})

describe("TemplateExampleControls", () => {
  it("empieza en «Sin datos», con las dos opciones, y no pide los casos", () => {
    const view = show()

    expect(view.container.querySelector('[role="tablist"]')?.getAttribute("aria-label")).toBe("Datos del documento")
    expect(tabs(view).map((tab) => [tab.textContent, tab.getAttribute("aria-selected")])).toEqual([["Sin datos", "true"], ["Con ejemplo", "false"]])
    expect(view.container.querySelector("[data-template-example-cases]")).toBeNull()
    expect(templateApi.getTemplateExampleCases).not.toHaveBeenCalled()
  })

  it("al elegir «Con ejemplo» pide los casos y marca la primera opción de cada uno", async () => {
    const view = show()

    fireEvent.mouseDown(tabs(view)[1]!, { button: 0 })

    await waitFor(() => expect(view.container.querySelector("[data-template-example-cases]")).not.toBeNull())
    expect(templateApi.getTemplateExampleCases).toHaveBeenCalledExactlyOnceWith("oficial")
    expect(tabs(view).map((tab) => tab.getAttribute("aria-selected"))).toEqual(["false", "true"])
    expect(view.container.querySelector("[data-template-example-cases]")?.getAttribute("aria-label")).toBe("Casos de prueba")
    expect(radios(view, "practicas").map((radio) => radio.textContent)).toEqual(["Si hay horas de prácticas (APE)", "Si no hay horas de prácticas (APE)"])
    expect([checked(view, "practicas"), checked(view, "modalidad")]).toEqual(["Si hay horas de prácticas (APE)", "Presencial"])
    expect(view.container.querySelector('[data-template-example-case="practicas"]')?.textContent).toContain("Caso de prueba: Prácticas")
  })

  it("al cambiar un caso avisa con todos los elegidos, y vuelve a «Sin datos»", async () => {
    const onCases = vi.fn()
    const view = show({ start: true, onCases })
    await waitFor(() => expect(radios(view, "practicas")).toHaveLength(2))

    fireEvent.click(radios(view, "practicas")[1]!)
    fireEvent.click(radios(view, "modalidad")[1]!)

    expect(onCases.mock.calls).toEqual([[{ practicas: "No" }], [{ practicas: "No", modalidad: "En línea" }]])
    expect([checked(view, "practicas"), checked(view, "modalidad")]).toEqual(["Si no hay horas de prácticas (APE)", "En línea"])
    fireEvent.mouseDown(tabs(view)[0]!, { button: 0 })
    expect(view.container.querySelector("[data-template-example-cases]")).toBeNull()
  })

  it("si lo elegido ya no existe, marca la opción por omisión", async () => {
    const view = show({ start: true, initial: { practicas: "Quizá", modalidad: "En línea" } })

    await waitFor(() => expect(radios(view, "practicas")).toHaveLength(2))
    expect([checked(view, "practicas"), checked(view, "modalidad")]).toEqual(["Si hay horas de prácticas (APE)", "En línea"])
  })

  it("sin preguntas condicionales solo muestra las dos opciones", async () => {
    templateApi.getTemplateExampleCases.mockResolvedValue({ casos: [] })
    const view = show({ start: true })

    await waitFor(() => expect(templateApi.getTemplateExampleCases).toHaveBeenCalled())
    await waitFor(() => expect(view.container.querySelector('[data-skeleton="template-example-cases"]')).toBeNull())
    expect(view.container.querySelector("[data-template-example-cases]")).toBeNull()
  })

  it("mientras llegan los casos muestra un esqueleto, y si fallan lo dice", async () => {
    templateApi.getTemplateExampleCases.mockReturnValueOnce(new Promise(() => {}))
    const loading = show({ start: true })
    expect(loading.container.querySelector('[data-skeleton="template-example-cases"]')).not.toBeNull()
    loading.unmount()

    templateApi.getTemplateExampleCases.mockRejectedValue(new ApiError("No hay documento guardado.", 404))
    const failed = show({ start: true })
    await waitFor(() => expect(failed.container.textContent).toContain("No hay documento guardado"))
  })
})
