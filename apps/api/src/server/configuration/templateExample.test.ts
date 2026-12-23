// @vitest-environment node
import { printedTable } from "@silabos/shared/lib/sheetTable"
import { acceptedAnswers } from "@silabos/shared/lib/templateAnswers"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { templateFormSchema, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { describe, expect, it } from "vitest"
import { exampleAnswers, exampleCases, exampleSnapshot, exampleTable, exampleVariables, pickedOptions } from "./templateExample"
import { goldenTemplate } from "./testing"
import type { PhpRecord } from "./phpValues"

const cell = (inline: DocumentNode[], attrs: DocumentNode["attrs"] = {}): DocumentNode => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: inline }] })
const fixed = (value: string): DocumentNode => cell(value === "" ? [] : [{ type: "text", text: value }])
const answer = (id: string, kind = "texto", extra: Record<string, unknown> = {}): DocumentNode =>
  cell([{ type: "response", attrs: { kind, options: [], value: null, id, ...extra } as never }])
const auto = (attrs: DocumentNode["attrs"]): DocumentNode => cell([{ type: "auto", attrs }])
const row = (content: DocumentNode[], repeat?: string): DocumentNode => ({ type: "tableRow", ...(repeat ? { attrs: { repeat: { id: repeat } } } : {}), content })

const unit: DocumentNode = {
  type: "table",
  attrs: { repeat: { id: "tabla_unidad" } },
  content: [
    row([fixed("Unidad"), auto({ kind: "numero" }), fixed("Nombre"), answer("nombre")]),
    row([fixed("Semana"), fixed("Horas"), fixed("Tema"), fixed("Fecha")]),
    row([auto({ kind: "numero" }), answer("horas", "numero"), answer("tema", "texto", { joinable: true }), answer("dia", "fecha")], "semana"),
    row([fixed("Total"), auto({ kind: "suma", id: "suma_horas" }), fixed(""), fixed("")]),
  ],
}

const marks: DocumentNode = {
  type: "table",
  content: [
    row([fixed("Tipo"), answer("basica", "una", { display: "marca", options: [{ const: "x", title: "X" }] }), answer("profesional", "una", { display: "marca", options: [{ const: "x", title: "X" }] })]),
    row([fixed("Nivel"), answer("nivel", "una", { options: [{ const: "alto", title: "Alto" }, { const: "bajo", title: "Bajo" }] }), answer("areas", "varias", { options: [{ const: "a", title: "A" }, { const: "b", title: "B" }, { const: "c", title: "C" }] })]),
    row([fixed("Escala"), answer("grado", "escala", { scaleMin: 1, scaleMax: 5 }), answer("hora", "hora")]),
    row([fixed("Lista"), answer("pasos", "lista"), fixed("")]),
  ],
}

const question = (clave: string, nombre: string, rest: Record<string, unknown>) => ({ clave, nombre, obligatoria: true, ...rest })

const form = (preguntas: Record<string, unknown>[]): TemplateForm => templateFormSchema.parse({ secciones: [{ clave: "datos", titulo: "Datos", preguntas }] })

const everyType = form([
  question("corta", "Nombre del proyecto", { tipo: "corta" }),
  question("parrafo", "Descripción", { tipo: "parrafo" }),
  question("lista", "Temas", { tipo: "lista" }),
  question("opciones", "Modalidad", { tipo: "desplegable", ajustes: { opciones: ["Presencial", "En línea"] } }),
  question("desplegable", "Jornada", { tipo: "desplegable", ajustes: { opciones: ["Matutina", "Nocturna"] } }),
  question("casillas", "Recursos", { tipo: "casillas", ajustes: { opciones: ["Aula", "Laboratorio", "Biblioteca"] } }),
  question("numero", "Cupos", { tipo: "numero", ajustes: { minimo: 20, maximo: 40 } }),
  question("escala", "Dificultad", { tipo: "escala", ajustes: { desde: 0, hasta: 4 } }),
  question("fecha", "Inicio", { tipo: "fecha" }),
  question("hora", "Entrada", { tipo: "hora" }),
  question("unidades", "Unidades", { tipo: "tabla", ajustes: { cuadricula: unit } }),
  question("otras", "Otras marcas", { tipo: "tabla", ajustes: { cuadricula: marks } }),
])

const conditional = form([
  question("practicas", "Prácticas", { tipo: "desplegable", ajustes: { opciones: ["Sí", "No"] } }),
  question("modalidad", "Modalidad", { tipo: "desplegable", ajustes: { opciones: ["Presencial", "En línea"] } }),
  question("con_practicas", "Con prácticas", { tipo: "corta", mostrar_si: { pregunta: "practicas", opciones: ["Sí"] } }),
  question("sin_practicas", "Sin prácticas", { tipo: "corta", mostrar_si: { pregunta: "practicas", opciones: ["No"] } }),
  question("plataforma", "Plataforma", { tipo: "corta", mostrar_si: { pregunta: "modalidad", opciones: ["En línea"] } }),
  question("unidades", "Unidades", { tipo: "tabla", mostrar_si: { pregunta: "practicas", opciones: ["Sí"] }, ajustes: { cuadricula: unit } }),
])

const template = goldenTemplate()

const keysOf = (snapshot: PhpRecord): string[] => (snapshot.sections as { fields: { key: string }[] }[]).flatMap(({ fields }) => fields.map(({ key }) => key))

describe("las respuestas de ejemplo", () => {
  it("dan a cada tipo de pregunta una respuesta que el formulario acepta", () => {
    const answers = exampleAnswers(everyType, {})

    expect(Object.keys(acceptedAnswers(everyType, answers))).toEqual(Object.keys(answers))
    expect(answers).toMatchObject({
      corta: "Ejemplo de Nombre del proyecto",
      opciones: "Presencial",
      desplegable: "Matutina",
      casillas: ["Aula", "Laboratorio"],
      numero: 20,
      escala: 2,
      fecha: "2026-03-16",
      hora: "08:00",
    })
    expect(answers.lista).toEqual(["Elemento de ejemplo 1", "Elemento de ejemplo 2", "Elemento de ejemplo 3"])
    expect(JSON.stringify(answers.parrafo)).toContain("Texto de ejemplo para «Descripción»")
  })

  it("respetan el mínimo y el máximo de la lista y el número", () => {
    const limited = form([
      question("pocos", "Pocos", { tipo: "lista", ajustes: { maximo: 2 } }),
      question("muchos", "Muchos", { tipo: "lista", ajustes: { minimo: 5 } }),
      question("grande", "Grande", { tipo: "numero", ajustes: { maximo: 4 } }),
    ])
    const answers = exampleAnswers(limited, {})

    expect([(answers.pocos as string[]).length, (answers.muchos as string[]).length, answers.grande]).toEqual([2, 5, 4])
    expect(Object.keys(acceptedAnswers(limited, answers))).toEqual(["pocos", "muchos", "grande"])
  })

  it("llenan las filas que se repiten con tres repeticiones y la tabla repetible con dos", () => {
    const table = exampleTable(unit) as { tabla_unidad: Record<string, unknown>[] }

    expect(table.tabla_unidad).toHaveLength(2)
    const [copy] = table.tabla_unidad as [{ nombre: string; semana: Record<string, unknown>[] }]
    expect(copy.nombre).toBe("Nombre de ejemplo 1")
    expect(copy.semana).toHaveLength(3)
    expect(copy.semana.map((line) => line.horas)).toEqual([2, 4, 6])
  })

  it("se imprimen con las celdas unidas de la segunda repetición y los números calculados", () => {
    const printed = printedTable(unit, exampleTable(unit))

    expect(printed).toHaveLength(2)
    expect(printed[0]!.filas.semana).toHaveLength(3)
    expect(printed[0]!.filas.semana.map((line) => line.numero_semana)).toEqual(["1", "2", "3"])
    expect(printed[0]!.celdas).toMatchObject({ nombre: "Nombre de ejemplo 1", numero_tabla: "1", suma_horas: "12" })
    expect(printed[1]!.celdas).toMatchObject({ numero_tabla: "2" })
    expect(printed[0]!.unidas).toEqual({ tema: [1] })
    expect(printed[0]!.filas.semana.map((line) => line.tema)).toEqual(["Tema de ejemplo 1", "", "Tema de ejemplo 3"])
  })

  it("llenan las celdas de elegir, marcar, escala, hora y lista; solo la primera marca se marca", () => {
    const answers = exampleTable(marks)

    expect(answers).toEqual({
      basica: "x",
      nivel: "alto",
      areas: ["a", "b"],
      grado: 3,
      hora: "08:00",
      pasos: ["Elemento de ejemplo 1", "Elemento de ejemplo 2", "Elemento de ejemplo 3"],
    })
    expect(printedTable(marks, answers)[0]!.celdas).toMatchObject({ basica: "X", profesional: "", nivel: "Alto", areas: "A\nB", grado: "3" })
  })

  it("dejan una tabla fija sin respuestas", () => {
    expect(exampleTable({ type: "table", content: [row([fixed("Solo texto")])] })).toEqual({})
  })
})

describe("los datos del sistema de ejemplo", () => {
  it("llevan su valor de muestra, y entre corchetes su nombre cuando no tienen", () => {
    const base = goldenTemplate()
    const definition = { ...base.definition, variables: { ...base.definition.variables, sin_muestra: { label: "Dato sin muestra", source: "identification.other" } } }
    const variables = exampleVariables({ ...base, definition })

    expect(variables.nombre_carrera).toBe("Software")
    expect(variables.sin_muestra).toBe("[Dato sin muestra]")
    expect(variables.firma_docente).toBe("\n\n\n\n")
    expect(variables.marca_unidad_basica).toBe("")
    expect(variables.marca_unidad_profesional).toBe("X")
  })
})

describe("los casos", () => {
  it("son una elección por cada pregunta de la que depende otra", () => {
    expect(exampleCases(conditional, template)).toEqual([
      {
        clave: "practicas",
        nombre: "Prácticas",
        opciones: [
          { valor: "Sí", etiqueta: "Sí" },
          { valor: "No", etiqueta: "No" },
        ],
        por_omision: "Sí",
      },
      {
        clave: "modalidad",
        nombre: "Modalidad",
        opciones: [
          { valor: "Presencial", etiqueta: "Presencial" },
          { valor: "En línea", etiqueta: "En línea" },
        ],
        por_omision: "Presencial",
      },
    ])
    expect(exampleCases(everyType, template)).toEqual([])
  })

  it("usan la primera opción cuando falta la elección o ya no existe", () => {
    const cases = exampleCases(conditional, template)

    expect(pickedOptions(cases, {})).toEqual({ practicas: "Sí", modalidad: "Presencial" })
    expect(pickedOptions(cases, { practicas: "No", modalidad: "Híbrida", otra: "x" })).toEqual({ practicas: "No", modalidad: "Presencial" })
    expect(pickedOptions(cases, { ["__proto__"]: "No" })).toEqual({ practicas: "Sí", modalidad: "Presencial" })
  })

  it("muestran y ocultan las preguntas que dependen de lo elegido", () => {
    expect(keysOf(exampleSnapshot(template, conditional, {}))).toEqual(["practicas", "modalidad", "con_practicas", "unidades"])
    expect(keysOf(exampleSnapshot(template, conditional, { practicas: "No", modalidad: "En línea" }))).toEqual(["practicas", "modalidad", "sin_practicas", "plataforma"])
    expect(keysOf(exampleSnapshot(template, conditional, { practicas: "Sí", modalidad: "En línea" }))).toEqual(["practicas", "modalidad", "con_practicas", "plataforma", "unidades"])
  })

  it("prueban los valores del dato del sistema del que depende una pregunta", () => {
    const rule = (prueba: string, valor = "0") => ({ condiciones: { union: "o", reglas: [{ dato: "horas_practicas", prueba, valor }] } })
    const byHours = form([question("con", "Con prácticas", { tipo: "corta", ...rule("mayor") }), question("sin", "Sin prácticas", { tipo: "corta", ...rule("igual") }), question("muchas", "Muchas horas", { tipo: "corta", ...rule("mayor", "40") })])

    expect(exampleCases(byHours, template)).toEqual([
      { clave: "sistema:horas_practicas", nombre: "Horas de prácticas (APE)", opciones: ["16", "0", "1", "40", "41"].map((valor) => ({ valor, etiqueta: valor })), por_omision: "16" },
    ])
    expect(keysOf(exampleSnapshot(template, byHours, {}))).toEqual(["con"])
    expect(keysOf(exampleSnapshot(template, byHours, { "sistema:horas_practicas": "0" }))).toEqual(["sin"])
    const many = exampleSnapshot(template, byHours, { "sistema:horas_practicas": "41" })
    expect(keysOf(many)).toEqual(["con", "muchas"])
    expect(many.template_variables).toMatchObject({ horas_practicas: "41" })
    const few = exampleCases(form([question("pocas", "Pocas", { tipo: "corta", ...rule("menor_igual", "20") })]), template)
    expect(few[0]!.opciones.map(({ valor }) => valor)).toEqual(["16", "0", "20", "21"])
  })

  it("arman con la tabla de ejemplo las preguntas que se muestran", () => {
    const snapshot = exampleSnapshot(template, conditional, {})

    expect(Object.keys(snapshot.answers as object)).toEqual(["practicas", "modalidad", "con_practicas", "sin_practicas", "plataforma", "unidades"])
    expect(JSON.stringify(snapshot.sections)).toContain("Nombre de ejemplo 1")
    expect(snapshot.template_variables).toMatchObject({ nombre_carrera: "Software" })
  })
})
