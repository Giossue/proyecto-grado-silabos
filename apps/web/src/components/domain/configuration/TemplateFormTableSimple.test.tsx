import { readFileSync } from "node:fs"
import path from "node:path"
import { act, fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import { card, mountForm, officialTemplate, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { JsonSchema } from "@/lib/templateCode"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Json = Record<string, unknown>
const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const schema = JSON.parse(readFileSync(path.join(folder, "plantilla.schema.json"), "utf8")) as JsonSchema
const officialJson = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { tablas: Record<string, Json>; colores: Json; estilos: Json }
const catalog = { colores: officialJson.colores, estilos: officialJson.estilos }

const columnsTable = (id: string): HTMLTableElement => {
  const legend = [...card(id).querySelectorAll("legend")].find((item) => item.textContent?.trim() === "Columnas")
  expect(legend, id).toBeTruthy()
  const table = legend!.closest("fieldset")!.querySelector("table")
  expect(table, id).toBeTruthy()
  return table!
}
const cellTexts = (row: Element): string[] => [...row.children].map((cell) => cell.textContent!.trim())

describe("Columnas de una tabla oficial en la tarjeta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue(schema)
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async (_id, _draft, target) => ({ code: structuredClone(officialJson.tablas["table" in target ? target.table : ""]), catalog }))
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("se ven como una tabla: una fila por columna con «Columna», «Obligatoria» y «Ayuda», y cambiar una celda no toca la carga sin «Aplicar»", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = JSON.stringify(payload())
    await pick(card("f-bibliografia"))

    const table = columnsTable("f-bibliografia")
    expect(cellTexts(table.querySelector("thead tr")!)).toEqual(["Columna", "Obligatoria", "Ayuda"])
    const rows = [...table.querySelectorAll("tbody tr")]
    const titles = rows.map((row) => row.querySelector<HTMLInputElement>("input")!.value)
    expect(titles.slice(0, 3)).toEqual(["Autor", "Título", "Año"])
    expect(rows.every((row) => row.children.length === 3)).toBe(true)
    expect(rows[0]!.querySelector<HTMLInputElement>("input")!.getAttribute("aria-label")).toBe("Título de la columna")
    expect(rows[0]!.querySelector('[role="switch"]')!.getAttribute("aria-label")).toBe("Obligatoria: Autor")
    expect(rows[0]!.querySelector("textarea")!.getAttribute("aria-label")).toBe("Ayuda: Autor")

    const help = rows[0]!.querySelector("textarea")!
    act(() => { fireEvent.change(help, { target: { value: "Apellido, inicial" } }) })
    expect((columnsTable("f-bibliografia").querySelector("tbody tr textarea") as HTMLTextAreaElement).value).toBe("Apellido, inicial")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(JSON.stringify(payload())).toBe(base)
  })
})
