import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { BlockDesignState, DesignedTable, RepeatableTableDesign, TemplateDraftPayload } from "@/api/template"
import { body, press, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, cardButton, changedFields, mountForm, officialTemplate, openMenu, pick, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const LIST = "Lista (el docente agrega entradas)"
const DESCRIPTION = "El docente agrega las entradas que necesite; en el documento salen con viñetas."
const SAME_COUNT = "Elija una lista anterior para «Misma cantidad que otra lista»."

const objectives: RepeatableTableDesign = {
  kind: "objetivos_especificos", label: "Objetivos específicos", list: "objetivos", item: "objetivo", min: 1, max: 8, initial: 1, band: null,
  shape: "entries", entry: { max_length: 1000, multiline: true, help: "Escribe un objetivo específico." }, same_count_as: null, columns: [],
  extras: { rules: [], entry_error: { message: "Un objetivo específico supera los 1000 caracteres.", signature: [1000] } },
}
const results: RepeatableTableDesign = {
  ...objectives, kind: "resultados_aprendizaje", label: "Resultados de aprendizaje", list: "resultados", item: "resultado", same_count_as: "objetivos_especificos/objetivos",
  entry: { max_length: 1000, multiline: true, help: "Cada resultado se redacta a partir del objetivo específico con el mismo número (punto 3)." },
  extras: { rules: [], entry_error: { message: "Un resultado de aprendizaje supera los 1000 caracteres.", signature: [1000] } },
}
const designs: Record<string, BlockDesignState> = { objetivos_especificos: { design: objectives, reason: null }, resultados_aprendizaje: { design: results, reason: null } }

const designedList = (sent: RepeatableTableDesign): DesignedTable => {
  const list = sent.list || "entradas"
  const items = { type: "string", maxLength: Number(sent.entry!.max_length), multiline: sent.entry!.multiline }
  return {
    kind: sent.kind,
    definition: { label: sent.label, props: {}, value: { [list]: { type: "array", minItems: 1, maxItems: 20, initial: 1, items } }, rules: [], layout: [] } as unknown as BlockDefinition,
    design: { ...sent, list },
    initial: { [list]: [""] },
  }
}
const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const editor = (id: string): HTMLElement => card(id).querySelector<HTMLElement>("[data-card-table]")!
const typeOf = (id: string): string => card(id).querySelector("[data-card-type]")!.textContent!.trim()
const chooseType = async (id: string, label: string): Promise<void> => {
  await openMenu(card(id).querySelector("[data-card-type]"))
  const item = [...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((entry) => entry.textContent?.trim() === label)
  expect(item, label).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}
const options = (): string[] => [...body().querySelectorAll('[role="option"]')].map((option) => option.textContent!.trim())
const contentOf = (payload: TemplateDraftPayload, key: string) => payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)!.content

describe("Lista (el docente agrega entradas)", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("los objetivos y los resultados se abren como listas normales, sin diseño fijo, y sin tocarlos no cambia nada", async () => {
    const plain = await mountForm({ template: officialTemplate() })
    const untouched = JSON.stringify(plain.payload())
    plain.unmount()
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs })

    for (const id of ["f-objetivos_especificos", "f-resultados_aprendizaje"]) {
      expect(typeOf(id)).toBe(LIST)
      expect(card(id).textContent).not.toContain("Esta tabla conserva")
      expect(card(id).textContent).not.toContain("Diseño fijo")
      expect(card(id).querySelector("[data-card-description]")!.textContent).toBe(DESCRIPTION)
      expect(editor(id).querySelector("[data-table-preview]")).toBeNull()
      expect(editor(id).querySelector("[data-list-preview] li")!.textContent).toMatch(/^(objetivo|resultado) 1$/)
    }
    expect(editor("f-objetivos_especificos").querySelector<HTMLInputElement>("[data-entry-length]")!.value).toBe("1000")
    expect(editor("f-objetivos_especificos").querySelector<HTMLInputElement>("[data-entry-help]")!.value).toBe("Escribe un objetivo específico.")
    expect(editor("f-objetivos_especificos").querySelector("[data-same-count]")!.getAttribute("aria-checked")).toBe("false")
    expect(editor("f-resultados_aprendizaje").querySelector("[data-same-count]")!.getAttribute("aria-checked")).toBe("true")
    expect(editor("f-resultados_aprendizaje").querySelector("[data-same-count-list]")!.textContent).toBe("Objetivos específicos")

    await press(editor("f-resultados_aprendizaje").querySelector("[data-same-count-list]"))
    expect(options()).toEqual(["Objetivos específicos"])
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" })
    await settle()

    await pick(buttonIn(editor("f-resultados_aprendizaje"), "Aplicar cambios")!)
    expect(templateApi.designRepeatableTable).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(untouched)
  })

  it("la primera lista no tiene listas anteriores: «Misma cantidad» marca el problema al aplicar", async () => {
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs })
    const base = JSON.stringify(payload())
    const list = editor("f-objetivos_especificos")

    await pick(list.querySelector("[data-same-count]")!)
    expect(list.textContent).toContain("No hay listas antes de esta tarjeta")
    const apply = buttonIn(list, "Aplicar cambios")!
    expect(apply.disabled).toBe(false)
    await pick(apply)

    expect(list.textContent).toContain(SAME_COUNT)
    expect(templateApi.designRepeatableTable).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(base)
  })

  it("una pregunta pasa a «Lista» desde el menú de tipos, se arma en la tarjeta y se deshace en un paso", async () => {
    vi.mocked(templateApi.designRepeatableTable).mockImplementation(async (_id, sent) => designedList(sent))
    const { payload } = await mountForm({ template: officialTemplate(), blockDesigns: designs })
    const base = payload()

    await chooseType("f-habilidades_blandas", LIST)
    expect(typeOf("f-habilidades_blandas")).toBe(LIST)
    const list = editor("f-habilidades_blandas")
    expect(list.querySelector("[data-table-add-column]")).toBeNull()
    expect([...list.querySelectorAll("h3")].map((title) => title.textContent)).toEqual(["Entradas", "Cada entrada", "Vista previa"])
    await typeIn(list.querySelector("[data-table-label]"), "Habilidades")
    await typeIn(list.querySelector("[data-table-item]"), "habilidad")
    await typeIn(list.querySelector("[data-entry-length]"), "500")
    await typeIn(list.querySelector("[data-entry-help]"), "Escriba una habilidad.")
    await pick(list.querySelector("[data-same-count]")!)
    await press(list.querySelector("[data-same-count-list]"))
    expect(options()).toEqual(["Objetivos específicos", "Resultados de aprendizaje"])
    fireEvent.click([...body().querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent?.trim() === "Resultados de aprendizaje")!)
    await settle()
    await pick(buttonIn(list, "Insertar lista")!)

    expect(templateApi.designRepeatableTable).toHaveBeenCalledWith("oficial", {
      kind: "lista_habilidades", new: true, label: "Habilidades", list: "", item: "habilidad", min: 1, max: 20, initial: 1, band: null,
      shape: "entries", entry: { max_length: 500, multiline: true, help: "Escriba una habilidad." }, same_count_as: "resultados_aprendizaje/resultados", columns: [],
    })
    const created = payload()
    expect(changedFields(base, created)).toEqual(["habilidades_blandas"])
    expect(contentOf(created, "habilidades_blandas")).toEqual({ type: "doc", content: [{ type: "documentBlock", attrs: { kind: "lista_habilidades", props: {}, value: { entradas: [""] } } }] })
    expect(typeOf("f-habilidades_blandas")).toBe(LIST)

    await typeIn(editor("f-habilidades_blandas").querySelector("[data-entry-length]"), "800")
    await pick(buttonIn(editor("f-habilidades_blandas"), "Aplicar cambios")!)
    expect(vi.mocked(templateApi.designRepeatableTable).mock.calls.at(-1)![1]).toMatchObject({ kind: "lista_habilidades", list: "entradas", entry: { max_length: 800 } })
    expect(vi.mocked(templateApi.designRepeatableTable).mock.calls.at(-1)![1]).not.toHaveProperty("new")

    await pick(cardButton(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(JSON.stringify(created))
    await pick(cardButton(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(JSON.stringify(base))
    expect(typeOf("f-habilidades_blandas")).toBe("Párrafo")
  })
})
