import { describe, expect, it } from "vitest"
import type { TemplateField, TemplateSectionPayload } from "@/api/template"
import { sectionsFromForm } from "@/lib/templateSections"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const answer = (attrs: Record<string, unknown>): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "r1", required: true, options: [], value: null, ...attrs } as never }] }] })
const option = (key: string, title: string) => ({ const: key, title })
const field = (key: string, label: string, content: DocumentNode, extra: Partial<TemplateField> = {}): TemplateField => ({ id: `f-${key}`, key, label, quien_llena: "carrera", content, ...extra })
const section = (key: string, title: string, fields: TemplateField[]): TemplateSectionPayload => ({ id: `s-${key}`, key, title, orientation: "portrait", fields })

describe("sectionsFromForm", () => {
  it("arma las tarjetas de cada tipo de pregunta y, al guardarlas sin cambios, sale el mismo formulario", () => {
    const base = (clave: string) => ({ clave, nombre: `Pregunta ${clave}`, obligatoria: true, ia_puede_leer: false })
    const text = (value: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
    const cell = (content: DocumentNode[]): DocumentNode => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [{ type: "paragraph", content }] })
    const cuadricula: DocumentNode = { type: "table", content: [{ type: "tableRow", content: [cell([{ type: "text", text: "Tema" }]), cell([{ type: "response", attrs: { kind: "texto", id: "tema", options: [], value: "", required: true, singleLine: true } as never }])] }] }
    const form = templateFormSchema.parse({
      secciones: [
        {
          clave: "datos",
          titulo: "Datos",
          preguntas: [
            { ...base("corta"), tipo: "corta", ayuda: "Una línea" },
            { ...base("parrafo"), tipo: "parrafo", ia_puede_leer: true, ajustes: { texto_inicial: text("El código de ética") } },
            { ...base("parrafo_opcional"), tipo: "parrafo", obligatoria: false },
            { ...base("lista"), tipo: "lista", ajustes: { minimo: 1, maximo: 4 } },
            { ...base("tiene"), tipo: "opciones", ajustes: { opciones: ["Sí", "No"], segun: { dato: "horas_practicas", regla: "diferente", valor: "0" } } },
            { ...base("cuales"), tipo: "casillas", ajustes: { opciones: ["A", "B"] }, mostrar_si: { pregunta: "tiene", opciones: ["Sí"] } },
          ],
        },
        {
          clave: "mas",
          titulo: "Más",
          preguntas: [
            { ...base("modalidad"), tipo: "desplegable", ajustes: { opciones: ["Presencial", "En línea"] } },
            { ...base("numero"), tipo: "numero", ajustes: { decimales: true } },
            { ...base("escala"), tipo: "escala", ajustes: { desde: 1, hasta: 5, etiqueta_desde: "Bajo", etiqueta_hasta: "Alto" } },
            { ...base("fecha"), tipo: "fecha" },
            { ...base("hora"), tipo: "hora", mostrar_si: { pregunta: "modalidad", opciones: ["Presencial", "En línea"] } },
            { ...base("tabla"), tipo: "tabla", ajustes: { cuadricula } },
          ],
        },
        { clave: "vacia", titulo: "Vacía", preguntas: [] },
      ],
    })

    const sections = sectionsFromForm(form)

    expect(sections.map(({ id, key, title }) => [id, key, title])).toEqual([["datos", "datos", "Datos"], ["mas", "mas", "Más"], ["vacia", "vacia", "Vacía"]])
    expect(templateFormSchema.parse(formFromSections(sections, (key) => key === "parrafo"))).toEqual(form)
  })
})

describe("formFromSections", () => {
  it("pasa cada pregunta con su clave, nombre, tipo, obligatoria, ayuda y permiso de la IA", () => {
    const sections = [
      section("datos", "Datos generales", [
        field("descripcion", "Descripción", answer({ kind: "texto" }), { help: "Escriba un resumen" }),
        field("codigo", "Código", answer({ kind: "texto", singleLine: true, required: false })),
      ]),
    ]

    const form = formFromSections(sections, (key) => key === "descripcion")

    expect(form).toEqual({
      secciones: [
        {
          clave: "datos",
          titulo: "Datos generales",
          preguntas: [
            { clave: "descripcion", nombre: "Descripción", tipo: "parrafo", obligatoria: true, ayuda: "Escriba un resumen", ia_puede_leer: true },
            { clave: "codigo", nombre: "Código", tipo: "corta", obligatoria: false, ia_puede_leer: false },
          ],
        },
      ],
    })
    expect(templateFormSchema.safeParse(form).success).toBe(true)
  })

  it("las elecciones llevan sus opciones y la escala su rango y etiquetas", () => {
    const sections = [
      section("s", "S", [
        field("modalidad", "Modalidad", answer({ kind: "una", display: "desplegable", options: [option("a", "Presencial"), option("b", "En línea")] })),
        field("nivel", "Nivel", answer({ kind: "escala", scaleMin: 1, scaleMax: 4, minLabel: "Bajo", maxLabel: "Alto" })),
        field("inicio", "Inicio", answer({ kind: "fecha" })),
      ]),
    ]

    const [modalidad, nivel, inicio] = formFromSections(sections, () => false).secciones[0]!.preguntas

    expect(modalidad).toMatchObject({ tipo: "desplegable", ajustes: { opciones: ["Presencial", "En línea"] } })
    expect(nivel).toMatchObject({ tipo: "escala", ajustes: { desde: 1, hasta: 4, etiqueta_desde: "Bajo", etiqueta_hasta: "Alto" } })
    expect(inicio).toMatchObject({ tipo: "fecha" })
    expect(inicio).not.toHaveProperty("ajustes")
  })

  it("solo un párrafo lleva su texto inicial, y no si quedó en blanco", () => {
    const texto_inicial: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "El código de ética" }] }] }
    const empty: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
    const saved = (extra: Partial<TemplateField>, attrs: Record<string, unknown> = {}) => formFromSections([section("s", "S", [field("etica", "Ética", answer({ kind: "texto", ...attrs }), extra)])], () => false)

    expect(saved({ texto_inicial }).secciones[0]!.preguntas[0]).toMatchObject({ tipo: "parrafo", ajustes: { texto_inicial } })
    expect(templateFormSchema.safeParse(saved({ texto_inicial })).success).toBe(true)
    expect(saved({ texto_inicial: empty }).secciones[0]!.preguntas[0]).not.toHaveProperty("ajustes")
    expect(saved({ texto_inicial }, { singleLine: true }).secciones[0]!.preguntas[0]).not.toHaveProperty("ajustes")
  })

  it("«Elegir y mostrar» lleva la condición que responde el sistema, y los demás tipos no", () => {
    const segun = { dato: "horas_practicas", regla: "diferente", valor: "0" } as const
    const yesNo = [option("o1", "Sí"), option("o2", "No")]
    const saved = (attrs: Record<string, unknown>) => formFromSections([section("s", "S", [field("practicas", "Prácticas", answer({ kind: "una", options: yesNo, ...attrs }), { segun })])], () => false)

    expect(saved({}).secciones[0]!.preguntas[0]).toMatchObject({ tipo: "opciones", ajustes: { opciones: ["Sí", "No"], segun } })
    expect(templateFormSchema.safeParse(saved({})).success).toBe(true)
    expect(saved({ display: "desplegable" }).secciones[0]!.preguntas[0]!.ajustes).toEqual({ opciones: ["Sí", "No"] })
  })

  it("una pregunta que se muestra según otra guarda cuál y con qué opciones", () => {
    const yesNo = answer({ kind: "una", id: "r_tiene", options: [option("o1", "Sí"), option("o2", "No")] })
    const shown = (show_if: TemplateField["show_if"]) => field("cual", "Cuál", answer({ kind: "texto", singleLine: true }), { show_if })
    const saved = (show_if: TemplateField["show_if"]) => formFromSections([section("s", "S", [field("tiene", "Tiene", yesNo), shown(show_if)])], () => false).secciones[0]!.preguntas

    expect(saved({ response: "r_tiene", options: ["o1"] })).toMatchObject([{ tipo: "opciones" }, { mostrar_si: { pregunta: "tiene", opciones: ["Sí"] } }])
    expect(saved({ response: "otra", options: ["o1"] })[1]).not.toHaveProperty("mostrar_si")
    expect(saved(null)[1]).not.toHaveProperty("mostrar_si")
  })

  it("deja fuera el texto fijo, que va al documento, y conserva la sección aunque quede sin preguntas", () => {
    const fixed: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Texto institucional" }] }] }
    const sections = [section("intro", "Introducción", [field("aviso", "Aviso", fixed, { quien_llena: "institucional" })])]

    expect(formFromSections(sections, () => false)).toEqual({ secciones: [{ clave: "intro", titulo: "Introducción", preguntas: [] }] })
  })

  it("una ayuda con solo espacios no se pasa", () => {
    const sections = [section("s", "S", [field("p", "P", answer({ kind: "texto" }), { help: "   " })])]

    expect(formFromSections(sections, () => false).secciones[0]!.preguntas[0]).not.toHaveProperty("ayuda")
  })
})
