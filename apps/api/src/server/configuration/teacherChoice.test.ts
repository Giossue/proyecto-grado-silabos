// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import type { PhpRecord } from "./phpValues"
import { profileProgress, profileTemplates } from "./subjectProfileFields"
import { fieldResponseNormalize } from "./templateRehearsal"
import { syllabusSectionPayload } from "./templatePresentation"
import { hasOwnText, markTeacherChoice } from "./teacherText"
import { fieldId, goldenFields, goldenTemplate, type FakeTemplateWorld } from "./testing"

const FIRST = "01a1c5bc-7a00-7000-8000-0000000000aa"

const index = (key: string) => goldenFields.findIndex((field) => field.key === key)
const DESCRIPCION = fieldId(index("descripcion"))
const SOLO_TEXTO = fieldId(index("sin_espacios"))

const line = (text: string): PhpRecord => ({ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text }] })
const doc = (...texts: string[]): PhpRecord => ({ type: "doc", content: texts.map(line) })
const space = (value = ""): PhpRecord => ({ type: "response", attrs: { kind: "texto", options: [], value } })
const textOf = (value: unknown): string => JSON.stringify((value as PhpRecord | null)?.content ?? null)

let templates: FakeTemplateWorld

const context = () => ({ template: templates.template!, definition: templates.template!.definition })
const teacherTemplates = () => profileTemplates(context())
const fieldOf = (id: string) => templates.template!.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields)).find((item) => item.id === id)!

async function teacherSees(id: string, held: unknown = null): Promise<PhpRecord> {
  const field = fieldOf(id)
  const section = { id: "s", key: "s", title: "S", orientation: "portrait", position: 1, blocks: [{ id: field.blockId, key: field.key, title: "", position: 1, fields: [field] }] }
  const setups = await teacherTemplates()
  return (syllabusSectionPayload(section, () => held ?? setups[id] ?? field.content, {}, templates.template!.definition, setups).fields as PhpRecord[])[0]
}

beforeEach(() => {
  templates = { template: goldenTemplate() }
})

describe("el docente recibe el texto de la plantilla en un editor", () => {
  it("sin nada guardado el campo no queda pendiente y el docente lo recibe en un editor", async () => {
    const progress = (await profileProgress(context(), [FIRST])).get(FIRST)!
    expect(progress.filled).toBe(progress.total)
    const field = await teacherSees(SOLO_TEXTO)
    expect(field).toMatchObject({ teacher_edits: true, teacher_editable: true })
    expect(textOf(field.value)).toContain("Solo texto")
  })

  it("el docente cambia el texto y queda como texto propio", async () => {
    const template = (await teacherTemplates())[SOLO_TEXTO]
    const own = fieldResponseNormalize(template, doc("Solo texto", "Agregado por el docente"), templates.template!.definition, "value", fieldOf(SOLO_TEXTO).content)
    expect(hasOwnText(own)).toBe(true)
    expect(textOf(own)).toContain("Agregado por el docente")
  })

  it("el docente guarda una opción pegada como texto normal", async () => {
    const template = (await teacherTemplates())[DESCRIPCION]
    const own = fieldResponseNormalize(template, doc("Enfoque: Aula invertida"), templates.template!.definition, "value", fieldOf(DESCRIPCION).content)
    expect(hasOwnText(own)).toBe(true)
    expect(textOf(own)).toContain("Enfoque: Aula invertida")
  })
})

describe("una plantilla guardada con las opciones antiguas de «Insertar opción»", () => {
  it("se carga y se ve igual que sin ellas, en el formulario y en el documento", async () => {
    const field = fieldOf(DESCRIPCION)
    const section = { id: "s", key: "s", title: "S", orientation: "portrait", position: 1, blocks: [{ id: field.blockId, key: field.key, title: "", position: 1, fields: [field] }] }
    const shown = async (setup: PhpRecord) => {
      const setups = { ...(await teacherTemplates()), [DESCRIPCION]: setup }
      return (syllabusSectionPayload(section, () => setup, {}, templates.template!.definition, setups).fields as PhpRecord[])[0]
    }
    const old = await shown(markTeacherChoice(doc("Enfoque: "), { kind: "una", options: ["Aula invertida", "Estudio de casos"] }))
    const plain = await shown(markTeacherChoice(doc("Enfoque: "), null))
    expect(old).not.toHaveProperty("teacher_options")
    expect(JSON.stringify(old)).toBe(JSON.stringify(plain))
  })
})

describe("los espacios «Texto libre» que Coordinación había guardado", () => {
  it("lo que el docente escribió en el espacio se conserva como su texto", async () => {
    const held = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Antes " }, space("Lo que escribió el docente")] }] }
    const field = await teacherSees(DESCRIPCION, held)
    expect(field.teacher_edits).toBe(true)
    expect(textOf(field.value)).toContain("Lo que escribió el docente")
    expect(JSON.stringify(field.value)).not.toContain("response")
  })
})
