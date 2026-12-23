import { describe, expect, it } from "vitest"
import { templateFormSchema, type FormQuestion, type TemplateForm } from "../schemas/templateForm"
import { acceptedAnswers, answerSchemaFor, isEmptyAnswer, ownAnswer, validateAnswers } from "./templateAnswers"

const base = { obligatoria: true }
const cell = (text: string, attrs?: Record<string, unknown>) => ({ type: "tableCell", content: [{ type: "paragraph", content: attrs ? [{ type: "response", attrs: { options: [], value: null, id: text, ...attrs } }] : [{ type: "text", text }] }] })
const preguntas = [
  { ...base, clave: "tema", nombre: "Tema", tipo: "corta" },
  { ...base, clave: "resumen", nombre: "Resumen", tipo: "parrafo" },
  { ...base, clave: "temas", nombre: "Temas", tipo: "lista", ajustes: { minimo: 2, maximo: 3 } },
  { ...base, clave: "modalidad", nombre: "Modalidad", tipo: "desplegable", ajustes: { opciones: ["Presencial", "En línea"] } },
  { ...base, clave: "jornada", nombre: "Jornada", tipo: "desplegable", ajustes: { opciones: ["Matutina", "Nocturna"] } },
  { ...base, clave: "recursos", nombre: "Recursos", tipo: "casillas", ajustes: { opciones: ["Aula", "Laboratorio"] } },
  { ...base, clave: "horas", nombre: "Horas", tipo: "numero", ajustes: { minimo: 0, maximo: 10 } },
  { ...base, clave: "nivel", nombre: "Nivel", tipo: "escala", ajustes: { desde: 1, hasta: 5 } },
  { ...base, clave: "inicio", nombre: "Inicio", tipo: "fecha" },
  { ...base, clave: "hora_clase", nombre: "Hora de clase", tipo: "hora" },
  {
    ...base,
    clave: "libros",
    nombre: "Libros",
    tipo: "tabla",
    ajustes: {
      cuadricula: {
        type: "table",
        content: [
          { type: "tableRow", content: [cell("Título"), cell("titulo", { kind: "texto" })] },
          { type: "tableRow", content: [cell("Tipo"), cell("tipo", { kind: "una", options: [{ const: "o1", title: "Libro" }], required: false })] },
        ],
      },
    },
  },
  { ...base, clave: "nota", nombre: "Nota", tipo: "corta", obligatoria: false },
]
const form = templateFormSchema.parse({ secciones: [{ clave: "datos", titulo: "Datos", preguntas }] }) as TemplateForm
const questionOf = (clave: string) => form.secciones[0].preguntas.find((question) => question.clave === clave) as FormQuestion
const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: text ? [{ type: "text", text }] : [] }] })
const messagesOf = (clave: string, value: unknown) => answerSchemaFor(questionOf(clave)).safeParse(value).error?.issues.map((issue) => issue.message) ?? []
const complete = {
  tema: "Álgebra",
  resumen: doc("Un curso"),
  temas: ["Uno", "Dos"],
  modalidad: "Presencial",
  jornada: "Nocturna",
  recursos: ["Aula"],
  horas: 2,
  nivel: 3,
  inicio: "2026-02-28",
  hora_clase: "07:30",
  libros: { titulo: "Cálculo", tipo: "o1" },
}

describe("valor de cada respuesta", () => {
  it("takes a string for a short text", () => {
    expect(answerSchemaFor(questionOf("tema")).parse("Álgebra")).toBe("Álgebra")
    expect(messagesOf("tema", 5)).toEqual(["La respuesta de «Tema» no es válida"])
  })

  it("takes a TipTap document for a paragraph", () => {
    expect(answerSchemaFor(questionOf("resumen")).parse(doc("Hola"))).toEqual(doc("Hola"))
    expect(messagesOf("resumen", "Hola")).toEqual(["La respuesta de «Resumen» no es válida"])
    expect(messagesOf("resumen", { type: "paragraph", content: [] })).toEqual(["La respuesta de «Resumen» no es válida"])
  })

  it("takes a list of strings for a list", () => {
    expect(answerSchemaFor(questionOf("temas")).parse(["Uno"])).toEqual(["Uno"])
    expect(messagesOf("temas", "Uno")).toEqual(["La respuesta de «Temas» no es válida"])
    expect(messagesOf("temas", ["Uno", 2])).toEqual(["La respuesta de «Temas» no es válida"])
  })

  it("takes one of the options for options and a dropdown", () => {
    expect(answerSchemaFor(questionOf("modalidad")).parse("En línea")).toBe("En línea")
    expect(messagesOf("modalidad", "Virtual")).toEqual(["La opción «Virtual» no está en «Modalidad»"])
    expect(messagesOf("jornada", ["Matutina"])).toEqual(["La respuesta de «Jornada» no es válida"])
  })

  it("takes options without repeats for checkboxes", () => {
    expect(answerSchemaFor(questionOf("recursos")).parse(["Laboratorio", "Aula"])).toEqual(["Laboratorio", "Aula"])
    expect(messagesOf("recursos", ["Aula", "Aula", "Patio"])).toEqual(["La opción «Aula» está repetida en «Recursos»", "La opción «Patio» no está en «Recursos»"])
    expect(messagesOf("recursos", "Aula")).toEqual(["La respuesta de «Recursos» no es válida"])
  })

  it("takes a whole number within the bounds for a number", () => {
    expect(answerSchemaFor(questionOf("horas")).parse(10)).toBe(10)
    for (const wrong of [11, 10.5, 2.5, Number.POSITIVE_INFINITY, "2"]) expect(messagesOf("horas", wrong), String(wrong)).toEqual(["Escriba en «Horas» un número entero del 0 al 10"])
  })

  it("takes up to two decimals for a number with decimals", () => {
    const decimal = { ...questionOf("horas"), ajustes: { minimo: 0.5, decimales: true } } as ReturnType<typeof questionOf>
    expect(answerSchemaFor(decimal).parse(12.55)).toBe(12.55)
    for (const wrong of [1.234, 0.25]) expect(answerSchemaFor(decimal).safeParse(wrong).error?.issues.map((issue) => issue.message), String(wrong)).toEqual(["Escriba en «Horas» un número desde 0,5, con hasta 2 decimales"])
  })

  it("takes a whole number from start to end for a scale", () => {
    expect(answerSchemaFor(questionOf("nivel")).parse(5)).toBe(5)
    expect(messagesOf("nivel", 0)).toEqual(["Elija en «Nivel» un número del 1 al 5"])
    expect(messagesOf("nivel", 2.5)).toEqual(["Elija en «Nivel» un número del 1 al 5"])
  })

  it("takes a real date as YYYY-MM-DD", () => {
    expect(answerSchemaFor(questionOf("inicio")).parse("2028-02-29")).toBe("2028-02-29")
    expect(messagesOf("inicio", "2026-02-30")).toEqual(["Elija en «Inicio» una fecha válida"])
    expect(messagesOf("inicio", "28/02/2026")).toEqual(["Elija en «Inicio» una fecha válida"])
  })

  it("takes a time as HH:MM", () => {
    expect(answerSchemaFor(questionOf("hora_clase")).parse("23:59")).toBe("23:59")
    expect(messagesOf("hora_clase", "24:00")).toEqual(["Escriba en «Hora de clase» una hora válida, de 00:00 a 23:59"])
  })

  it("takes a value per cell for a table", () => {
    expect(answerSchemaFor(questionOf("libros")).parse({ titulo: "Cálculo", tipo: "o1", antigua: 1 })).toEqual({ titulo: "Cálculo", tipo: "o1", antigua: 1 })
    expect(messagesOf("libros", { titulo: 3, tipo: "o9" })).toEqual(["La respuesta de «Libros › Título» no es válida", "La respuesta de «Libros › Tipo» no es válida"])
    expect(messagesOf("libros", ["Cálculo"])).toEqual(["La respuesta de «Libros» no es válida"])
  })

  it("lets every type stay unanswered", () => {
    for (const question of form.secciones[0].preguntas) {
      expect(answerSchemaFor(question).safeParse(undefined).success).toBe(true)
      expect(answerSchemaFor(question).safeParse(null).success).toBe(true)
    }
  })
})

describe("respuesta vacía", () => {
  it("counts an empty string, an empty document, an empty list and nothing as empty", () => {
    expect(isEmptyAnswer(questionOf("tema"), "")).toBe(true)
    expect(isEmptyAnswer(questionOf("tema"), "  ")).toBe(true)
    expect(isEmptyAnswer(questionOf("resumen"), doc(""))).toBe(true)
    expect(isEmptyAnswer(questionOf("resumen"), { type: "doc", content: [{ type: "paragraph" }, { type: "paragraph", content: [{ type: "text", text: " " }] }] })).toBe(true)
    expect(isEmptyAnswer(questionOf("temas"), [])).toBe(true)
    expect(isEmptyAnswer(questionOf("horas"), undefined)).toBe(true)
    expect(isEmptyAnswer(questionOf("horas"), null)).toBe(true)
  })

  it("counts any written value as answered", () => {
    expect(isEmptyAnswer(questionOf("tema"), "a")).toBe(false)
    expect(isEmptyAnswer(questionOf("resumen"), doc("Hola"))).toBe(false)
    expect(isEmptyAnswer(questionOf("resumen"), { type: "doc", content: [{ type: "table" }] })).toBe(false)
    expect(isEmptyAnswer(questionOf("temas"), [""])).toBe(false)
    expect(isEmptyAnswer(questionOf("horas"), 0)).toBe(false)
  })
})

describe("validar las respuestas del sílabo", () => {
  it("accepts a complete syllabus and ignores keys that are not in the form", () => {
    expect(validateAnswers(form, { ...complete, borrada: 42 }, { complete: true })).toEqual({ problems: [] })
    expect(validateAnswers(form, { constructor: "x" }, { complete: false })).toEqual({ problems: [] })
  })

  it("always reports a value of the wrong type", () => {
    expect(validateAnswers(form, { tema: 5, horas: "dos" }, { complete: false })).toEqual({
      problems: [{ clave: "tema", mensaje: "La respuesta de «Tema» no es válida" }, { clave: "horas", mensaje: "Escriba en «Horas» un número entero del 0 al 10" }],
    })
  })

  it("asks for the required questions only when the whole syllabus is checked", () => {
    const answers = { ...complete, tema: " ", resumen: doc(""), recursos: [], inicio: undefined, nota: "" }

    expect(validateAnswers(form, answers, { complete: false })).toEqual({ problems: [] })
    expect(validateAnswers(form, answers, { complete: true })).toEqual({
      problems: [
        { clave: "tema", mensaje: "Falta responder «Tema»" },
        { clave: "resumen", mensaje: "Falta responder «Resumen»" },
        { clave: "recursos", mensaje: "Falta responder «Recursos»" },
        { clave: "inicio", mensaje: "Falta responder «Inicio»" },
      ],
    })
  })

  it("asks for the required cells of a table when the whole syllabus is checked", () => {
    expect(validateAnswers(form, { ...complete, libros: { tipo: "o1" } }, { complete: false })).toEqual({ problems: [] })
    expect(validateAnswers(form, { ...complete, libros: { tipo: "o1" } }, { complete: true })).toEqual({ problems: [{ clave: "libros", mensaje: "Falta responder «Libros › Título»" }] })
    expect(validateAnswers(form, { ...complete, libros: {} }, { complete: true })).toEqual({ problems: [{ clave: "libros", mensaje: "Falta responder «Libros»" }] })
  })

  it("checks every row of a table that repeats", () => {
    const libros = structuredClone(questionOf("libros")) as FormQuestion & { tipo: "tabla" }
    libros.ajustes.cuadricula.content![0]!.attrs = { repeat: { id: "fila_libros" } }
    const rows = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [libros] }] } as TemplateForm

    expect(validateAnswers(rows, { libros: { fila_libros: [{ titulo: "Uno" }, { titulo: 3 }] } }, { complete: false })).toEqual({ problems: [{ clave: "libros", mensaje: "La respuesta de «Libros › Título» no es válida" }] })
    expect(validateAnswers(rows, { libros: { tipo: "o1", fila_libros: [{}] } }, { complete: true })).toEqual({ problems: [{ clave: "libros", mensaje: "Falta responder «Libros › Título»" }] })
    expect(validateAnswers(rows, { libros: { fila_libros: [{ titulo: "Uno" }, { titulo: "Dos" }] } }, { complete: true })).toEqual({ problems: [] })
  })

  it("bounds the items of a list only when the whole syllabus is checked", () => {
    expect(validateAnswers(form, { ...complete, temas: ["Uno"] }, { complete: false })).toEqual({ problems: [] })
    expect(validateAnswers(form, { ...complete, temas: ["Uno"] }, { complete: true })).toEqual({ problems: [{ clave: "temas", mensaje: "Agregue al menos 2 elementos en «Temas»" }] })
    expect(validateAnswers(form, { ...complete, temas: ["1", "2", "3", "4"] }, { complete: true })).toEqual({ problems: [{ clave: "temas", mensaje: "Deje como máximo 3 elementos en «Temas»" }] })
  })
})

describe("acceptedAnswers", () => {
  it("keeps every answer the form accepts", () => {
    expect(acceptedAnswers(form, complete)).toEqual(complete)
  })

  it("drops what the form no longer asks, what it rejects and what is empty", () => {
    expect(acceptedAnswers(form, { tema: "Álgebra", retirada: "Algo", modalidad: "Nocturna", horas: 2.5, nota: "", resumen: doc("") })).toEqual({ tema: "Álgebra" })
  })

  it("keep what was written when a question changes between one line and a paragraph", () => {
    const list = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Uno" }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Dos " }, { type: "text", text: "tres" }] }] }] }] }
    expect(acceptedAnswers(form, { resumen: "Derivadas\nIntegrales", tema: list })).toEqual({
      tema: "Uno Dos tres",
      resumen: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Derivadas" }] }, { type: "paragraph", content: [{ type: "text", text: "Integrales" }] }] },
    })
  })

  it("keep the chosen options that still exist", () => {
    expect(acceptedAnswers(form, { recursos: ["Aula", "Proyector"] })).toEqual({ recursos: ["Aula"] })
    expect(acceptedAnswers(form, { recursos: ["Proyector"] })).toEqual({})
  })

  it("in a table drops only the cells the form no longer accepts or has, and keeps the rest", () => {
    expect(acceptedAnswers(form, { libros: { titulo: "Cálculo", tipo: "o9", quitada: "Algo" } })).toEqual({ libros: { titulo: "Cálculo" } })
    expect(acceptedAnswers(form, { libros: { tipo: "o9" } })).toEqual({})
    const repeated = templateFormSchema.parse({
      secciones: [{ clave: "datos", titulo: "Datos", preguntas: [{ ...base, clave: "filas", nombre: "Filas", tipo: "tabla", ajustes: { cuadricula: { type: "table", content: [{ type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [cell("autor", { kind: "texto" }), cell("nivel", { kind: "una", options: [{ const: "o1", title: "Alto" }], required: false })] }] } } }] }],
    }) as TemplateForm
    expect(acceptedAnswers(repeated, { filas: { fila: [{ autor: "Ana", nivel: "o1" }, { autor: "Luis", nivel: "x" }] } })).toEqual({ filas: { fila: [{ autor: "Ana", nivel: "o1" }, { autor: "Luis" }] } })
  })
})

describe("ownAnswer", () => {
  it("keeps only the cells of the table, also inside its repeated rows", () => {
    expect(ownAnswer(questionOf("libros"), { titulo: "Cálculo", otra: "x".repeat(50) })).toEqual({ titulo: "Cálculo" })
    const repeated = { ...questionOf("libros"), ajustes: { cuadricula: { type: "table", content: [{ type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [cell("autor", { kind: "texto" })] }] } } } as FormQuestion
    expect(ownAnswer(repeated, { fila: [{ autor: "Ana", otra: 1 }, { autor: "Luis" }], autor: "Suelto" })).toEqual({ fila: [{ autor: "Ana" }, { autor: "Luis" }] })
    const joinable = { ...questionOf("libros"), ajustes: { cuadricula: { type: "table", content: [{ type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [cell("autor", { kind: "texto", joinable: true })] }] } } } as FormQuestion
    expect(ownAnswer(joinable, { fila: [{ autor: "Ana" }, { "+unidas": ["autor", "otra"] }] })).toEqual({ fila: [{ autor: "Ana" }, { "+unidas": ["autor"] }] })
    expect(ownAnswer(repeated, { fila: [{ autor: "Ana" }, { "+unidas": ["autor"] }] })).toEqual({ fila: [{ autor: "Ana" }, {}] })
    expect(ownAnswer(questionOf("tema"), "Álgebra")).toBe("Álgebra")
  })
})
