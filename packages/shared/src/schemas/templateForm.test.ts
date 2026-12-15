import { describe, expect, it } from "vitest"
import type { DocumentNode } from "../lib/templateDocument"
import { schemaErrors } from "./issues"
import { QUESTION_TYPES, VARIABLE_NODE, documentVariables, formQuestions, templateDocumentSchema, templateFormSchema, validateDocument, type TemplateForm } from "./templateForm"

const question = (overrides: Record<string, unknown> = {}) => ({ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ...overrides })
const formOf = (...preguntas: unknown[]) => ({ secciones: [{ clave: "datos", titulo: "Datos", preguntas }] })
const errorsOf = (...preguntas: unknown[]) => schemaErrors(templateFormSchema, formOf(...preguntas))
const answer = (id?: string) => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", ...(id ? { id } : {}) } }] }] })
const grid = (...cells: unknown[]) => ({ type: "table", content: [{ type: "tableRow", content: cells }] })
const table = (ajustes: unknown) => question({ clave: "libros", nombre: "Libros", tipo: "tabla", ajustes })

describe("formulario de la plantilla", () => {
  it("lists the question types", () => {
    expect(QUESTION_TYPES).toEqual(["corta", "parrafo", "lista", "opciones", "casillas", "desplegable", "numero", "escala", "fecha", "hora", "tabla"])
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
            table({ cuadricula: grid(answer("autor"), answer("titulo")) }),
          ],
        },
      ],
    }
    const result = templateFormSchema.safeParse(input)

    expect(result.success).toBe(true)
    const form = result.data as TemplateForm
    expect(form.secciones[0].titulo).toBe("Datos")
    expect(form.secciones[0].preguntas[0]).toEqual({ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ayuda: "Escriba el tema" })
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

  it("shows a question only for options of an earlier question", async () => {
    const choice = question({ clave: "tiene", nombre: "Tiene", tipo: "opciones", ajustes: { opciones: ["Sí", "No"] } })
    const shown = (mostrar_si: unknown) => question({ clave: "cual", nombre: "Cuál", mostrar_si })
    const form = (...preguntas: unknown[]) => ({ secciones: [{ clave: "datos", titulo: "Datos", preguntas }] })
    const problems = async (...preguntas: unknown[]) => Object.values((await schemaErrors(templateFormSchema, form(...preguntas))) ?? {}).flat()

    expect(await problems(choice, shown({ pregunta: "tiene", opciones: ["Sí"] }))).toEqual([])
    expect(await problems(choice, shown({ pregunta: "tiene", opciones: ["Tal vez"] }))).toEqual(["«Cuál» se muestra según una opción que ya no existe"])
    const gone = ["«Cuál» se muestra según una pregunta con opciones que ya no está antes"]
    expect(await problems(shown({ pregunta: "tiene", opciones: ["Sí"] }), choice)).toEqual(gone)
    expect(await problems(question({ clave: "tiene" }), shown({ pregunta: "tiene", opciones: ["Sí"] }))).toEqual(gone)
    expect(await problems(choice, shown({ pregunta: "tiene", opciones: [] }))).toEqual(["Elija cuándo se muestra la pregunta"])
  })

  it("accepts only the known types", async () => {
    expect(await errorsOf(question({ tipo: "archivo" }))).toEqual({ "secciones.0.preguntas.0.tipo": ["Elija un tipo de pregunta válido"] })
  })

  it("takes no settings for date and time, and short text only takes its validation", async () => {
    expect(await errorsOf(question({ tipo: "corta", ajustes: { minimo: 1 } }))).toEqual({ "secciones.0.preguntas.0.ajustes": ["Los ajustes de la pregunta no son válidos"] })
    for (const tipo of ["fecha", "hora"]) {
      expect(await errorsOf(question({ tipo, ajustes: { minimo: 1 } }))).toEqual({ "secciones.0.preguntas.0.ajustes": ["Este tipo de pregunta no lleva ajustes"] })
    }
  })

  it("lets a paragraph start with a written text, and only with text", async () => {
    const start = (...content: unknown[]) => question({ tipo: "parrafo", ajustes: { texto_inicial: { type: "doc", content } } })
    const bold = { type: "paragraph", content: [{ type: "text", text: "Respeto", marks: [{ type: "bold" }] }] }
    const result = templateFormSchema.safeParse(formOf(start(bold)))

    expect(result.data?.secciones[0]!.preguntas[0]!.ajustes).toEqual({ texto_inicial: { type: "doc", content: [bold] } })
    expect(await errorsOf(question({ tipo: "parrafo", ajustes: { texto_inicial: "Respeto" } }))).toEqual({ "secciones.0.preguntas.0.ajustes.texto_inicial": ["El documento no es válido"] })
    for (const node of [{ type: "response", attrs: { kind: "texto" } }, { type: "variable", attrs: { origen: "sistema", clave: "materia" } }]) {
      expect(await errorsOf(start({ type: "paragraph", content: [node] }))).toEqual({ "secciones.0.preguntas.0.ajustes.texto_inicial": ["El texto inicial solo lleva texto"] })
    }
  })

  it("lets the system answer «Elegir y mostrar» with one of its data", async () => {
    const choice = (segun: unknown, opciones = ["Sí", "No"], tipo = "opciones") => question({ tipo, ajustes: { opciones, segun } })
    const problem = async (...given: Parameters<typeof choice>) => Object.values(await errorsOf(choice(...given)) ?? {}).flat()

    expect(templateFormSchema.parse(formOf(choice({ dato: "horas_practicas", regla: "diferente", valor: " 0 " }))).secciones[0]!.preguntas[0]!.ajustes).toEqual({ opciones: ["Sí", "No"], segun: { dato: "horas_practicas", regla: "diferente", valor: "0" } })
    expect(templateFormSchema.safeParse(formOf(choice({ dato: "horas_practicas", regla: "existe" }))).success).toBe(true)
    expect(await problem({ dato: "", regla: "existe" })).toEqual(["Elija el dato del sistema en «Tema»"])
    expect(await problem({ dato: " ", regla: "igual", valor: "0" })).toEqual(["Elija el dato del sistema en «Tema»"])
    expect(await problem({ dato: "horas_practicas", regla: "parecido" })).toEqual(["Elija cómo se compara el dato"])
    expect(await problem({ dato: "horas_practicas", regla: "igual", valor: "" })).toEqual(["Escriba con qué se compara el dato en «Tema»"])
    expect(await problem({ dato: "horas_practicas", regla: "mayor", valor: "diez" })).toEqual(["Escriba un número para comparar el dato en «Tema»"])
    expect(await problem({ dato: "horas_practicas", regla: "existe" }, ["Sí"])).toEqual(["La condición de «Tema» necesita dos opciones"])
    expect(await problem({ dato: "horas_practicas", regla: "existe" }, ["Sí", "No"], "casillas")).toEqual(["Solo «Elegir y mostrar» puede usar un dato del sistema"])
  })

  it("accepts a table that only has text", async () => {
    const fixed = { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "2.5 PUNTOS" }] }] }
    expect(templateFormSchema.safeParse(formOf(table({ cuadricula: grid(fixed) }))).success).toBe(true)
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

  it("keeps whether a number takes decimals", async () => {
    expect(templateFormSchema.parse(formOf(question({ tipo: "numero", ajustes: { decimales: true } }))).secciones[0]!.preguntas[0]).toMatchObject({ ajustes: { decimales: true } })
    expect(await errorsOf(question({ tipo: "numero", ajustes: { decimales: "sí" } }))).toEqual({ "secciones.0.preguntas.0.ajustes.decimales": ["Los ajustes de la pregunta no son válidos"] })
  })

  it("starts a scale at 0 or 1 and ends it from 2 to 10", async () => {
    expect(await errorsOf(question({ tipo: "escala", ajustes: { desde: 2, hasta: 11 } }))).toEqual({
      "secciones.0.preguntas.0.ajustes.desde": ["La escala de «Tema» empieza en 0 o en 1"],
      "secciones.0.preguntas.0.ajustes.hasta": ["La escala de «Tema» termina en un número del 2 al 10"],
    })
    expect(await errorsOf(question({ tipo: "escala", ajustes: { desde: 1, hasta: 1 } }))).toEqual({ "secciones.0.preguntas.0.ajustes.hasta": ["La escala de «Tema» termina en un número del 2 al 10"] })
  })

  it("asks a table for its grid, with at least one cell to fill and a key of its own in each", async () => {
    const problem = async (ajustes: unknown) => Object.values(await errorsOf(table(ajustes))).flat()

    expect(await problem(undefined)).toEqual(["Dibuje la tabla antes de guardarla"])
    expect(await problem({ cuadricula: { type: "paragraph" } })).toEqual(["Los ajustes de la pregunta no son válidos"])
    expect(await problem({ cuadricula: grid({ type: "tableCell", content: [{ type: "paragraph" }] }) })).toEqual(["Elija al menos una celda que llene el docente en «Libros»"])
    expect(await problem({ cuadricula: grid(answer("autor"), answer("autor")) })).toEqual(["Cada celda que llena el docente en «Libros» lleva su propia clave"])
    expect(await problem({ cuadricula: grid(answer()) })).toEqual(["Cada celda que llena el docente en «Libros» lleva su propia clave"])
    expect(await problem({ cuadricula: grid(answer("autor"), answer("titulo")) })).toEqual([])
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
