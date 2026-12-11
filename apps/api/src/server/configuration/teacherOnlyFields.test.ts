// @vitest-environment node
import { describe, expect, it } from "vitest"
import { officialDefinition, officialSections } from "./officialTemplate"
import type { PhpRecord } from "./phpValues"
import { profileFields, profileProgress, profileTemplates } from "./subjectProfileFields"
import { DraftRequest, prepareDraft } from "./templateDraft"
import { syllabusSectionPayload, teacherEditable, type SyllabusTemplate, type TemplateField } from "./templatePresentation"
import { fieldResponseNormalize } from "./templateRehearsal"
import { careerResponse, fieldCarried, normalizeFieldDocument, type TemplateDefinition } from "./templateRuntime"
import { hasOwnText } from "./teacherText"

const definition = { document: {}, variables: {}, blocks: {}, response_policy: "protected", teacher_fields: ["propio"] } as unknown as TemplateDefinition
const coordinated = { ...definition, teacher_fields: [] } as TemplateDefinition
const withPlan = { ...definition, blocks: { plan: { label: "Plan", value: [], layout: [] } } } as unknown as TemplateDefinition

const line = (text: string): PhpRecord => (text === "" ? { type: "paragraph", attrs: { textAlign: "left" } } : { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text }] })
const doc = (...texts: string[]): PhpRecord => ({ type: "doc", content: texts.map(line) })
const head = (...texts: string[]): PhpRecord => ({ type: "tableRow", content: texts.map((text) => ({ type: "tableHeader", content: [line(text)] })) })
const row = (...texts: string[]): PhpRecord => ({ type: "tableRow", content: texts.map((text) => ({ type: "tableCell", content: [line(text)] })) })
const grid = (...rows: PhpRecord[]): PhpRecord => ({ type: "doc", content: [{ type: "table", content: [head("Resultado", "ALTA (A)"), ...rows] }] })
const blankRows = (count: number): PhpRecord[] => Array.from({ length: count }, () => row("", ""))
const four = grid(...blankRows(4))
const ethics = doc("Se aplicará el código de ética.")
const empty = doc("")

const rowsOf = (document: unknown): string[][] => {
  const found: string[][] = []
  const text = (node: PhpRecord): string => (node.type === "text" ? String(node.text) : ((node.content ?? []) as PhpRecord[]).map(text).join(""))
  const visit = (node: PhpRecord): void => {
    if (node.type === "tableRow") found.push(((node.content ?? []) as PhpRecord[]).map(text))
    else for (const child of (node.content ?? []) as PhpRecord[]) visit(child)
  }
  visit(document as PhpRecord)
  return found
}
const textOf = (document: unknown): string => {
  const node = document as PhpRecord
  return node.type === "text" ? String(node.text) : ((node?.content ?? []) as PhpRecord[]).map(textOf).join("")
}

const fieldOf = (content: PhpRecord): TemplateField => ({ id: "f", blockId: "b", key: "propio", label: "Propio", responsible: "carrera", content })

function templateWith(content: PhpRecord, using: TemplateDefinition = definition): SyllabusTemplate {
  return { id: "t", modifiedAt: null, definition: using, sections: [{ id: "s", key: "s", title: "S", orientation: "portrait", position: 1, blocks: [{ id: "b", key: "propio", title: "Propio", position: 1, fields: [fieldOf(content)] }] }] }
}

const contextFor = (content: PhpRecord, using: TemplateDefinition = definition) => ({ template: templateWith(content, using), definition: using })

const teacherTemplate = async (content: PhpRecord) => profileTemplates(contextFor(content)).f

async function shown(content: PhpRecord, held: unknown): Promise<PhpRecord> {
  const context = contextFor(content)
  const section = context.template.sections[0]
  const templates = profileTemplates(context)
  return (syllabusSectionPayload(section, () => held ?? templates.f ?? content, {}, definition, templates).fields as PhpRecord[])[0]
}

const careerText = (content: PhpRecord, value: PhpRecord) => careerResponse(content, value, coordinated)

describe("S2: un campo «Solo el docente» no usa el proyecto de carrera", () => {
  it("no aparece en el proyecto de carrera ni cuenta como «Sin definir»", async () => {
    const context = contextFor(ethics)
    expect(profileFields(context)).toEqual([])
    expect(profileProgress(context, ["m"]).get("m")).toEqual({ filled: 0, total: 0 })
  })

})

describe("S3: el docente recibe el contenido de la plantilla y lo edita entero", () => {
  it("un texto se edita entero, sin aviso ni plantilla de espacios", async () => {
    const field = await shown(ethics, null)
    expect(field.teacher_edits).toBe(true)
    expect(field).not.toHaveProperty("template")
    const written = fieldResponseNormalize(await teacherTemplate(ethics), { ...doc("Mi compromiso"), attrs: { ownText: true } }, definition, "value", ethics)
    expect(hasOwnText(written)).toBe(true)
    expect(textOf((await shown(ethics, written)).value)).toBe("Mi compromiso")
  })

  it("vacío, lo escribe en el mismo editor de siempre", async () => {
    const field = await shown(empty, null)
    expect(field.teacher_editable).toBe(true)
    expect(field).not.toHaveProperty("teacher_edits")
    expect(textOf(fieldResponseNormalize(await teacherTemplate(empty), doc("Lo escribe el docente"), definition, "value", empty))).toBe("Lo escribe el docente")
  })

  it("lo que no tocó sigue a la plantilla cuando Administración cambia el texto", async () => {
    const generated = await teacherTemplate(ethics)
    const reverted = fieldResponseNormalize(generated, { ...ethics, attrs: { ownText: true } }, definition, "value", ethics)
    expect(textOf((await shown(doc("Texto nuevo de Administración"), reverted)).value)).toBe("Texto nuevo de Administración")
    expect(textOf((await shown(doc("Texto nuevo de Administración"), generated)).value)).toBe("Texto nuevo de Administración")
  })

  it.each([
    ["que venía del proyecto de carrera", careerText(ethics, doc("Texto de la carrera"))],
    ["con la marca «El docente puede editar este texto»", careerText(ethics, { ...doc("Texto de la carrera"), attrs: { teacherEdits: true } })],
    ["propio del docente", { ...doc("Texto de la carrera"), attrs: { ownText: true } }],
    ["guardado sin marcas", doc("Texto de la carrera")],
  ])("conserva un texto %s al mostrarlo, copiarlo y heredarlo", async (_name, held) => {
    const template = await teacherTemplate(ethics)
    expect(textOf((await shown(ethics, held)).value)).toBe("Texto de la carrera")
    expect(textOf(fieldResponseNormalize(template, held, definition, "value", ethics))).toBe("Texto de la carrera")
    expect(textOf(fieldCarried(template, held, definition, ethics))).toBe("Texto de la carrera")
  })

  it("conserva como texto lo contestado en una respuesta que ponía Coordinación", async () => {
    const answered = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Modalidad: " }, { type: "response", attrs: { kind: "varias", options: [{ const: "o1", title: "Aula" }, { const: "o2", title: "Virtual" }], value: ["o1", "o2"] } }] }] }
    for (const content of [empty, ethics]) {
      const template = await teacherTemplate(content)
      expect(textOf((await shown(content, answered)).value)).toBe("Modalidad: Aula, Virtual")
      expect(textOf(fieldResponseNormalize(template, answered, definition, "value", content))).toBe("Modalidad: Aula, Virtual")
    }
  })

  it("una copia sin escribir de una plantilla anterior con otras filas vacías sigue a la vigente", async () => {
    expect(rowsOf((await shown(four, normalizeFieldDocument(grid(row("", "")), definition))).value)).toHaveLength(5)
  })

  it("una tabla con formulario sigue con su formulario", async () => {
    const content: PhpRecord = { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "plan", props: [], value: [] } }] }
    expect(profileTemplates(contextFor(content, withPlan))).toEqual({})
    expect(teacherEditable(fieldOf(content), {})).toBe(true)
  })
})

describe("S4: la tabla de texto de un campo «Solo el docente»", () => {
  it("admite filas aunque la plantilla empiece con cuatro vacías", async () => {
    expect((await shown(four, null)).row_tables).toEqual([true])
  })

  it("agrega y quita filas dejando al menos una, con la X en la celda", async () => {
    const template = await teacherTemplate(four)
    const save = (value: PhpRecord) => fieldResponseNormalize(template, { ...value, attrs: { ownText: true } }, definition, "value", four)
    expect(rowsOf(save(grid(row("Analiza", "X"))))).toEqual([["Resultado", "ALTA (A)"], ["Analiza", "X"]])
    expect(rowsOf(save(grid(...blankRows(4), row("Otro", "X"))))).toHaveLength(6)
    expect(() => save(grid())).toThrow("tablas")
  })

  it("no admite cambiar columnas ni encabezados", async () => {
    const template = await teacherTemplate(four)
    const save = (value: PhpRecord) => fieldResponseNormalize(template, { ...value, attrs: { ownText: true } }, definition, "value", four)
    expect(() => save(grid(row("Analiza", "X", "extra")))).toThrow()
    expect(() => save({ type: "doc", content: [{ type: "table", content: [head("Otro", "ALTA (A)"), row("a", "")] }] })).toThrow("encabezados")
  })

  it("al heredarlo conserva las filas del docente", async () => {
    const template = await teacherTemplate(four)
    const own = fieldResponseNormalize(template, { ...grid(row("Analiza", "X"), row("Evalúa", "")), attrs: { ownText: true } }, definition, "value", four)
    expect(rowsOf(fieldCarried(template, own, definition, four))).toEqual(rowsOf(own))
  })

  it("en un campo de Coordinación, varias filas vacías siguen siendo fijas", () => {
    expect(() => careerResponse(four, grid(row("Analiza", "X")), coordinated)).toThrow("tablas")
  })
})

describe("S1: guardar «¿Quién lo llena?» desde el editor de la plantilla", () => {
  const draft = (extra: PhpRecord, responsible = "carrera") =>
    new DraftRequest(prepareDraft({ version: 1, sections: [{ key: "s", title: "S", fields: [{ key: "propio", label: "P", quien_llena: responsible, content: doc("x") }] }], ...extra }), definition).definition().teacher_fields

  it("guarda las claves que llena solo el docente y permite quitarlas", () => {
    expect(draft({ teacher_fields: ["propio"] })).toEqual(["propio"])
    expect(draft({ teacher_fields: [] })).toEqual([])
  })

  it("sin la lista conserva la vigente y no admite un campo que nadie llena", () => {
    expect(draft({})).toEqual(["propio"])
    expect(draft({ teacher_fields: ["propio"] }, "institucional")).toEqual([])
  })

  it("rechaza una clave que no es un campo", () => {
    expect(() => draft({ teacher_fields: ["otro"] })).toThrow()
  })
})

describe("S7: la plantilla oficial", () => {
  const fields = officialSections().flatMap((section) => section.fields.map((field) => ({ ...field, section: section.key })))
  const teacher = officialDefinition().teacher_fields as string[]

  it("Coordinación ya no llena ningún campo: arma el banco de opciones de la carrera", () => {
    expect(fields.filter((field) => field.responsible === "carrera" && !teacher.includes(field.key))).toEqual([])
  })

  it("todo campo que no es texto fijo lo llena el docente, en el orden del documento", () => {
    expect(teacher).toEqual(fields.filter((field) => field.responsible !== "institucional").map((field) => field.key))
    expect(fields.filter((field) => teacher.includes(field.key)).every((field) => field.responsible === "carrera")).toBe(true)
  })

  it("el punto 8, la verificación de bibliografía y las firmas no los llena nadie", () => {
    const nobody = fields.filter((field) => field.responsible === "institucional").map((field) => field.key)
    expect(nobody).toEqual(["indicadores_evaluacion", "componentes_evaluacion", "verificacion_bibliografia", "firmas"])
  })

  it("el docente recibe el punto 9 como tabla repetible de la plantilla y el punto 10 como texto editable", () => {
    const official = officialDefinition()
    const received = (key: string) => {
      const source = fields.find((item) => item.key === key)!
      const target = { id: key, blockId: key, key, label: "", responsible: source.responsible, content: source.content }
      const section = { id: "s", key: "s", title: "S", orientation: "portrait", position: 1, blocks: [{ id: key, key, title: "", position: 1, fields: [target] }] }
      return (syllabusSectionPayload(section, () => source.content, {}, official).fields as PhpRecord[])[0]
    }
    expect(received("contribucion_perfil")).toMatchObject({ teacher_editable: true, value: { content: [{ type: "documentBlock", attrs: { kind: "contribucion_perfil" } }] } })
    expect(received("contribucion_perfil")).not.toHaveProperty("teacher_edits")
    expect(received("conducta_etica")).toMatchObject({ teacher_edits: true, teacher_editable: true })
    expect(received("unidades")).not.toHaveProperty("teacher_edits")
  })

  it("el punto 9 empieza con cuatro filas vacías", () => {
    const nine = fields.find((field) => field.key === "contribucion_perfil")!
    const [block] = normalizeFieldDocument(nine.content, officialDefinition()).content as PhpRecord[]
    expect((block.attrs as PhpRecord).value).toEqual({ filas: Array.from({ length: 4 }, () => ({ resultado: "", nivel: null, perfil: "" })) })
  })
})

describe("corregir un encabezado en la plantilla no borra la tabla del docente", () => {
  const renamed = (...rows: PhpRecord[]): PhpRecord => ({ type: "doc", content: [{ type: "table", content: [head("Resultados", "ALTA (A)"), ...rows] }] })
  const own = (): PhpRecord => ({ ...grid(row("DOCENTE 1", "X"), row("DOCENTE 2", "")), attrs: { ownText: true } })
  const corrected = renamed(...blankRows(4))

  it("al reconstruir o copiar también las conserva", async () => {
    const template = await teacherTemplate(corrected)
    const carried = fieldCarried(template, own(), definition, corrected)
    expect(rowsOf(carried)).toEqual([["Resultados", "ALTA (A)"], ["DOCENTE 1", "X"], ["DOCENTE 2", ""]])
  })

  it("el docente sigue sin poder cambiar un encabezado al guardar", async () => {
    const template = await teacherTemplate(corrected)
    expect(() => fieldResponseNormalize(template, own(), definition, "value", corrected)).toThrow()
  })
})

describe("qué campo del docente es obligatorio en el formulario", () => {
  const space = (attrs: PhpRecord): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Respuesta: " }, { type: "response", attrs: { kind: "texto", value: "", ...attrs } }] }] })

  it("lo es cuando el servidor lo exige al enviar: un campo en blanco, con texto propio o con una respuesta obligatoria", async () => {
    expect((await shown(empty, null)).required).toBe(true)
    expect((await shown(ethics, null)).required).toBe(true)
    expect((await shown(space({}), null)).required).toBe(true)
  })

  it("no lo es cuando solo tiene respuestas opcionales", async () => {
    expect((await shown(space({ required: false }), null)).required).toBe(false)
  })

  it("un «Texto libre» con formato y opcional se escribe con la cinta y no es obligatorio", async () => {
    const lone: PhpRecord = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "response", attrs: { kind: "texto", value: "", format: true, required: false } }] }] }
    const field = await shown(lone, null)
    expect(JSON.stringify(field.template ?? field.value)).not.toContain("response")
    expect(field.required).toBe(false)
  })
})

describe("cambiar el control de un «Texto libre» lleva lo escrito al control nuevo", () => {
  const box = (attrs: PhpRecord = {}, value = ""): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "response", attrs: { kind: "texto", options: [], value, ...attrs } }] }] })
  const answerOf = (document: unknown): unknown => {
    const node = document as PhpRecord
    if (node?.type === "response") return (node.attrs as PhpRecord).value
    return ((node?.content ?? []) as PhpRecord[]).map(answerOf).find((value) => value !== undefined)
  }

  it.each([
    ["apagando «Con formato»", { format: false }],
    ["apagando «Obligatoria» en una plantilla anterior", { required: false }],
  ])("el formulario muestra en el cuadro lo que escribió con formato, %s", async (_name, attrs) => {
    const field = await shown(box(attrs), doc("Uno", "Dos"))
    expect(JSON.stringify(field.template)).toContain("response")
    expect(answerOf(field.value)).toBe("Uno\nDos")
  })
})
