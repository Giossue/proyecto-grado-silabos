import { describe, expect, it } from "vitest"
import type { DocumentNode } from "../lib/templateDocument"
import { schemaErrors } from "./issues"
import { COLUMN_TYPES, QUESTION_TYPES, VARIABLE_NODE, documentVariables, formQuestions, templateDocumentSchema, templateFormSchema, validateDocument, type TemplateForm } from "./templateForm"

const question = (overrides: Record<string, unknown> = {}) => ({ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ia_puede_leer: false, ...overrides })
const formOf = (...preguntas: unknown[]) => ({ secciones: [{ clave: "datos", titulo: "Datos", preguntas }] })
const errorsOf = (...preguntas: unknown[]) => schemaErrors(templateFormSchema, formOf(...preguntas))
const column = (overrides: Record<string, unknown> = {}) => ({ clave: "autor", nombre: "Autor", tipo: "corta", obligatoria: true, ...overrides })
const table = (ajustes: unknown) => question({ clave: "libros", nombre: "Libros", tipo: "tabla", ajustes })

describe("formulario de la plantilla", () => {
  it("lists the question types and the column types", () => {
    expect(QUESTION_TYPES).toEqual(["corta", "parrafo", "lista", "opciones", "casillas", "desplegable", "numero", "escala", "fecha", "hora", "tabla"])
    expect(COLUMN_TYPES).toEqual(["corta", "parrafo", "opciones", "casillas", "desplegable", "numero", "escala", "fecha", "hora"])
  })

  it("accepts every type, trims the texts and flattens the questions with their section", () => {
    const input = {
      secciones: [
        {
          clave: "datos",
          titulo: " Datos ",
          preguntas: [
            question({ nombre: " Tema ", ayuda: " Escriba el tema " }),
            question({ clave: "resumen", tipo: "parrafo" }),
            question({ clave: "temas", tipo: "lista", ajustes: { minimo: 0, maximo: 3 } }),
            question({ clave: "modalidad", tipo: "opciones", ajustes: { opciones: [" Presencial ", "En línea"] } }),
          ],
        },
        {
          clave: "plan",
          titulo: "Plan",
          preguntas: [
            question({ clave: "recursos", tipo: "casillas", ajustes: { opciones: ["Aula"] } }),
            question({ clave: "jornada", tipo: "desplegable", ajustes: { opciones: ["Matutina"] } }),
            question({ clave: "horas", tipo: "numero", ajustes: { minimo: -1.5, maximo: 2.5 } }),
            question({ clave: "nivel", tipo: "escala", ajustes: { desde: 0, hasta: 10, etiqueta_desde: " Bajo ", etiqueta_hasta: "Alto" } }),
            question({ clave: "inicio", tipo: "fecha" }),
            question({ clave: "hora_clase", tipo: "hora" }),
            table({ columnas: [column(), column({ clave: "tipo", nombre: "Tipo", tipo: "opciones", ajustes: { opciones: ["Libro"] } })], filas_minimo: 1, filas_maximo: 5 }),
          ],
        },
      ],
    }
    const result = templateFormSchema.safeParse(input)

    expect(result.success).toBe(true)
    const form = result.data as TemplateForm
    expect(form.secciones[0].titulo).toBe("Datos")
    expect(form.secciones[0].preguntas[0]).toEqual({ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ayuda: "Escriba el tema", ia_puede_leer: false })
    expect(form.secciones[0].preguntas[3].ajustes).toEqual({ opciones: ["Presencial", "En línea"] })
    expect(form.secciones[1].preguntas[3].ajustes).toEqual({ desde: 0, hasta: 10, etiqueta_desde: "Bajo", etiqueta_hasta: "Alto" })
    expect(formQuestions(form).map(({ section, question }) => `${section.clave}.${question.clave}`)).toEqual([
      "datos.tema", "datos.resumen", "datos.temas", "datos.modalidad",
      "plan.recursos", "plan.jornada", "plan.horas", "plan.nivel", "plan.inicio", "plan.hora_clase", "plan.libros",
    ])
  })

  it("asks for snake_case keys of up to 120 characters", async () => {
    expect(await errorsOf(question({ clave: "Tema Uno" }))).toEqual({ "secciones.0.preguntas.0.clave": ["La clave «Tema Uno» debe empezar con una letra minúscula y usar solo minúsculas, números y guiones bajos"] })
    expect(await errorsOf(question({ clave: "a".repeat(121) }))).toEqual({ "secciones.0.preguntas.0.clave": [`La clave «${"a".repeat(121)}» admite hasta 120 caracteres`] })
    expect(await errorsOf(question({ clave: "" }))).toEqual({ "secciones.0.preguntas.0.clave": ["Escriba la clave de la pregunta"] })
    expect(await schemaErrors(templateFormSchema, { secciones: [{ clave: "1datos", titulo: "Datos", preguntas: [] }] })).toEqual({
      "secciones.0.clave": ["La clave «1datos» debe empezar con una letra minúscula y usar solo minúsculas, números y guiones bajos"],
    })
    expect(templateFormSchema.safeParse(formOf(question({ clave: "a".repeat(120) }))).success).toBe(true)
  })

  it("asks for a trimmed name and title of up to 180 characters", async () => {
    expect(await errorsOf(question({ nombre: "   " }))).toEqual({ "secciones.0.preguntas.0.nombre": ["Escriba el nombre de la pregunta"] })
    expect(await errorsOf(question({ nombre: "x".repeat(181) }))).toEqual({ "secciones.0.preguntas.0.nombre": ["El nombre admite hasta 180 caracteres"] })
    expect(await schemaErrors(templateFormSchema, { secciones: [{ clave: "datos", titulo: " ", preguntas: [] }] })).toEqual({ "secciones.0.titulo": ["Escriba el título de la sección"] })
  })

  it("asks for a help text only when it is present", async () => {
    expect(await errorsOf(question({ ayuda: "  " }))).toEqual({ "secciones.0.preguntas.0.ayuda": ["Escriba la ayuda o quítela"] })
  })

  it("keeps question keys unique in the whole form and section keys unique among sections", async () => {
    const input = {
      secciones: [
        { clave: "datos", titulo: "Datos", preguntas: [question({ clave: "x" })] },
        { clave: "datos", titulo: "Plan", preguntas: [question({ clave: "x" })] },
      ],
    }

    expect(await schemaErrors(templateFormSchema, input)).toEqual({
      "secciones.1.clave": ["La clave «datos» está repetida"],
      "secciones.1.preguntas.0.clave": ["La clave «x» está repetida"],
    })
    expect(templateFormSchema.safeParse({ secciones: [{ clave: "x", titulo: "X", preguntas: [question({ clave: "x" })] }] }).success).toBe(true)
  })

  it("accepts only the known types", async () => {
    expect(await errorsOf(question({ tipo: "archivo" }))).toEqual({ "secciones.0.preguntas.0.tipo": ["Elija un tipo de pregunta válido"] })
  })

  it("takes no settings for short text, paragraph, date and time", async () => {
    for (const tipo of ["corta", "parrafo", "fecha", "hora"]) {
      expect(await errorsOf(question({ tipo, ajustes: { minimo: 1 } }))).toEqual({ "secciones.0.preguntas.0.ajustes": ["Este tipo de pregunta no lleva ajustes"] })
    }
  })

  it("bounds a list with whole numbers and a minimum not above the maximum", async () => {
    const list = (ajustes: unknown) => question({ tipo: "lista", ajustes })

    expect(templateFormSchema.safeParse(formOf(list(undefined))).success).toBe(true)
    expect(await errorsOf(list({ minimo: -1, maximo: 0 }))).toEqual({
      "secciones.0.preguntas.0.ajustes.minimo": ["El mínimo de «Tema» debe ser un número entero desde 0"],
      "secciones.0.preguntas.0.ajustes.maximo": ["El máximo de «Tema» debe ser un número entero desde 1"],
    })
    expect(await errorsOf(list({ minimo: 1.5 }))).toEqual({ "secciones.0.preguntas.0.ajustes.minimo": ["El mínimo de «Tema» debe ser un número entero desde 0"] })
    expect(await errorsOf(list({ minimo: 4, maximo: 3 }))).toEqual({ "secciones.0.preguntas.0.ajustes.minimo": ["El mínimo de «Tema» no puede ser mayor que el máximo"] })
  })

  it("asks for at least one non-empty, unique option in choices", async () => {
    for (const tipo of ["opciones", "casillas", "desplegable"]) {
      expect(await errorsOf(question({ tipo, ajustes: { opciones: [] } }))).toEqual({ "secciones.0.preguntas.0.ajustes.opciones": ["Agregue al menos una opción en «Tema»"] })
    }
    expect(await errorsOf(question({ tipo: "opciones" }))).toEqual({ "secciones.0.preguntas.0.ajustes.opciones": ["Agregue al menos una opción en «Tema»"] })
    expect(await errorsOf(question({ tipo: "casillas", ajustes: { opciones: ["Uno", " ", " Uno"] } }))).toEqual({
      "secciones.0.preguntas.0.ajustes.opciones.1": ["Escriba el texto de cada opción de «Tema»"],
      "secciones.0.preguntas.0.ajustes.opciones.2": ["La opción «Uno» está repetida en «Tema»"],
    })
  })

  it("bounds a number with a minimum not above the maximum", async () => {
    expect(await errorsOf(question({ tipo: "numero", ajustes: { minimo: 5, maximo: 2 } }))).toEqual({ "secciones.0.preguntas.0.ajustes.minimo": ["El mínimo de «Tema» no puede ser mayor que el máximo"] })
    expect(templateFormSchema.safeParse(formOf(question({ tipo: "numero" }))).success).toBe(true)
  })

  it("keeps a number shown as hours and rejects any other format", async () => {
    expect(templateFormSchema.parse(formOf(question({ tipo: "numero", ajustes: { formato: "horas" } }))).secciones[0]!.preguntas[0]).toMatchObject({ ajustes: { formato: "horas" } })
    expect(await errorsOf(question({ tipo: "numero", ajustes: { formato: "dias" } }))).toEqual({ "secciones.0.preguntas.0.ajustes.formato": ["Los ajustes de la pregunta no son válidos"] })
  })

  it("starts a scale at 0 or 1 and ends it from 2 to 10", async () => {
    expect(await errorsOf(question({ tipo: "escala", ajustes: { desde: 2, hasta: 11 } }))).toEqual({
      "secciones.0.preguntas.0.ajustes.desde": ["La escala de «Tema» empieza en 0 o en 1"],
      "secciones.0.preguntas.0.ajustes.hasta": ["La escala de «Tema» termina en un número del 2 al 10"],
    })
    expect(await errorsOf(question({ tipo: "escala", ajustes: { desde: 1, hasta: 1 } }))).toEqual({ "secciones.0.preguntas.0.ajustes.hasta": ["La escala de «Tema» termina en un número del 2 al 10"] })
  })

  it("asks a table for unique columns of simple types and bounded rows", async () => {
    expect(await errorsOf(table({ columnas: [] }))).toEqual({ "secciones.0.preguntas.0.ajustes.columnas": ["Agregue al menos una columna en «Libros»"] })
    expect(await errorsOf(table(undefined))).toEqual({ "secciones.0.preguntas.0.ajustes.columnas": ["Agregue al menos una columna en «Libros»"] })
    expect(await errorsOf(table({ columnas: [column({ tipo: "tabla" }), column({ clave: "temas", tipo: "lista" })] }))).toEqual({
      "secciones.0.preguntas.0.ajustes.columnas.0.tipo": ["Elija un tipo válido para la columna"],
      "secciones.0.preguntas.0.ajustes.columnas.1.tipo": ["Elija un tipo válido para la columna"],
    })
    expect(await errorsOf(table({ columnas: [column(), column({ clave: "titulo", nombre: " " }), column({ clave: "Tipo" })] }))).toEqual({
      "secciones.0.preguntas.0.ajustes.columnas.1.nombre": ["Escriba el nombre de la columna"],
      "secciones.0.preguntas.0.ajustes.columnas.2.clave": ["La clave «Tipo» debe empezar con una letra minúscula y usar solo minúsculas, números y guiones bajos"],
    })
    expect(await errorsOf(table({ columnas: [column(), column({ nombre: "Otro" })], filas_minimo: 3, filas_maximo: 2 }))).toEqual({
      "secciones.0.preguntas.0.ajustes.columnas.1.clave": ["La clave «autor» está repetida en «Libros»"],
      "secciones.0.preguntas.0.ajustes.filas_minimo": ["El mínimo de filas de «Libros» no puede ser mayor que el máximo"],
    })
    expect(await errorsOf(table({ columnas: [column()], filas_minimo: -1, filas_maximo: 0 }))).toEqual({
      "secciones.0.preguntas.0.ajustes.filas_minimo": ["El mínimo de filas de «Libros» debe ser un número entero desde 0"],
      "secciones.0.preguntas.0.ajustes.filas_maximo": ["El máximo de filas de «Libros» debe ser un número entero desde 1"],
    })
  })

  it("checks the settings of each column with the rules of its type", async () => {
    const columns = [
      column({ tipo: "opciones", nombre: "Tipo", ajustes: { opciones: [] } }),
      column({ clave: "nivel", nombre: "Nivel", tipo: "escala", ajustes: { desde: 3, hasta: 5 } }),
    ]

    expect(await errorsOf(table({ columnas: columns }))).toEqual({
      "secciones.0.preguntas.0.ajustes.columnas.0.ajustes.opciones": ["Agregue al menos una opción en «Libros › Tipo»"],
      "secciones.0.preguntas.0.ajustes.columnas.1.ajustes.desde": ["La escala de «Libros › Nivel» empieza en 0 o en 1"],
    })
    expect(await errorsOf(table({ columnas: [column({ tipo: "fecha", ajustes: { opciones: ["x"] } })] }))).toEqual({
      "secciones.0.preguntas.0.ajustes.columnas.0.ajustes": ["Este tipo de pregunta no lleva ajustes"],
    })
  })
})

describe("documento de la plantilla", () => {
  const variable = (origen: string, clave: string) => ({ type: VARIABLE_NODE, attrs: { origen, clave } })
  const doc = (...content: DocumentNode[]): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content }] })
  const form = templateFormSchema.parse(formOf(question(), question({ clave: "resumen", tipo: "parrafo" }))) as TemplateForm

  it("accepts any TipTap node and checks the variable nodes", async () => {
    const input = { type: "doc", content: [{ type: "table", attrs: { colwidth: [10, 20], extra: null }, content: [{ type: "text", text: "Hola", marks: [{ type: "bold" }] }] }, { type: "paragraph", content: [variable("formulario", "tema")] }] }

    expect(templateDocumentSchema.safeParse(input).data).toEqual(input)
    expect(await schemaErrors(templateDocumentSchema, doc(variable("docente", "tema"), variable("sistema", "Nombre")))).toEqual({
      "content.0.content.0.attrs": ["Cada variable debe indicar su origen, formulario o sistema, y una clave válida"],
      "content.0.content.1.attrs": ["Cada variable debe indicar su origen, formulario o sistema, y una clave válida"],
    })
    expect(await schemaErrors(templateDocumentSchema, { type: "paragraph", content: [] })).toEqual({ type: ["El documento no es válido"] })
  })

  it("lists the variables in the order they are used, once each", () => {
    const input = doc(variable("sistema", "nombre_docente"), { type: "text", text: " y " }, variable("formulario", "tema"), variable("sistema", "nombre_docente"))

    expect(documentVariables(input)).toEqual([{ origen: "sistema", clave: "nombre_docente" }, { origen: "formulario", clave: "tema" }])
  })

  it("reports the variables that the form or the system do not have", () => {
    const input = doc(variable("formulario", "tema"), variable("formulario", "objetivo"), variable("sistema", "nombre_docente"), variable("sistema", "rector"))

    expect(validateDocument(input, form, ["nombre_docente"])).toEqual([
      "La variable «objetivo» no existe en el formulario",
      "La variable «rector» no existe en los datos del sistema",
    ])
    expect(validateDocument(doc(variable("formulario", "resumen")), form, [])).toEqual([])
  })
})
