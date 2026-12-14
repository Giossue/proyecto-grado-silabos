import { describe, expect, it } from "vitest"
import type { TemplateForm } from "../schemas/templateForm"
import { isNotice, tableNotes, tableNotices } from "./sheetNotices"

const base = { obligatoria: true }
const asked = (clave: string, rest: object) => ({ ...base, clave, nombre: `Pregunta ${clave}`, ...rest })
const table = (clave: string, opciones: string[]) => asked(clave, { tipo: "tabla", ajustes: { cuadricula: { type: "table", content: [] } }, mostrar_si: { pregunta: "tiene", opciones } })
const notices = (segun: object | null, ...shown: string[][]) => {
  const source = asked("tiene", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"], ...(segun ? { segun } : {}) } })
  const form = { secciones: [{ clave: "s", titulo: "S", preguntas: [source, ...shown.map((opciones, index) => table(`t${index}`, opciones)), asked("suelta", { tipo: "tabla", ajustes: {} })] }] } as unknown as TemplateForm
  return [...tableNotices(form, { horas_practicas: "Horas de prácticas (APE)" })].map(([key, { clave, texto }]) => [key, clave, texto])
}
const texts = (segun: object) => notices(segun, ["Sí"], ["No"]).map(([, , texto]) => texto)

describe("tableNotices", () => {
  it("say when each table comes out, with the data of the system", () => {
    expect(notices({ dato: "horas_practicas", regla: "diferente", valor: "0" }, ["Sí"], ["No"])).toEqual([
      ["t0", "sistema:aviso:t0", "Si hay horas de prácticas (APE)"],
      ["t1", "sistema:aviso:t1", "Si no hay horas de prácticas (APE)"],
    ])
    expect(isNotice("aviso:t0")).toBe(true)
    expect(isNotice("horas_practicas")).toBe(false)
  })

  it("read well with every comparison", () => {
    const dato = "horas_practicas"
    expect(texts({ dato, regla: "existe" })).toEqual(["Si hay horas de prácticas (APE)", "Si no hay horas de prácticas (APE)"])
    expect(texts({ dato, regla: "mayor", valor: "0" })).toEqual(["Si hay horas de prácticas (APE)", "Si no hay horas de prácticas (APE)"])
    expect(texts({ dato, regla: "igual", valor: "0" })).toEqual(["Si no hay horas de prácticas (APE)", "Si hay horas de prácticas (APE)"])
    expect(texts({ dato, regla: "igual", valor: "16" })).toEqual(["Si horas de prácticas (APE) es 16", "Si horas de prácticas (APE) no es 16"])
    expect(texts({ dato, regla: "diferente", valor: "16" })).toEqual(["Si horas de prácticas (APE) no es 16", "Si horas de prácticas (APE) es 16"])
    expect(texts({ dato: "otro", regla: "menor", valor: "3" })).toEqual(["Si otro es menor que 3", "Si otro no es menor que 3"])
  })

  it("name the question when the teacher answers it, and say nothing of a table that always comes out", () => {
    expect(notices(null, ["Sí", "No"])).toEqual([["t0", "formulario:aviso:t0", "Si «Pregunta tiene» es «Sí» o «No»"]])
    expect(notices({ dato: "horas_practicas", regla: "existe" }, ["Sí", "No"])).toEqual([])
  })
})

describe("tableNotes", () => {
  const repeating = { type: "table", content: [{ type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: null, id: "a" } }, { type: "auto", attrs: { kind: "suma", id: "total" } }] }] }] }] }
  const form = {
    secciones: [
      {
        clave: "s",
        titulo: "S",
        preguntas: [
          asked("tiene", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"], segun: { dato: "horas_practicas", regla: "diferente", valor: "0" } } }),
          { ...asked("con", { tipo: "tabla", ajustes: { cuadricula: repeating } }), mostrar_si: { pregunta: "tiene", opciones: ["Sí"] } },
          asked("libre", { tipo: "tabla", ajustes: { cuadricula: repeating } }),
          asked("fija", { tipo: "tabla", ajustes: { cuadricula: { type: "table", content: [] } } }),
        ],
      },
    ],
  } as unknown as TemplateForm
  const names = { horas_practicas: "Horas de prácticas (APE)" }

  it("abre y cierra el bloque condicional y explica los signos de la tabla", () => {
    const notes = tableNotes(form, names)
    expect(notes.get("con")).toEqual({
      before: [
        { clave: "sistema:aviso:con", texto: "Si hay horas de prácticas (APE)" },
        { clave: "formulario:aviso:filas:con", texto: "↻ fila que se repite por cada una que escriba el docente · Σ se calcula solo" },
      ],
      after: [{ clave: "sistema:aviso:fin:con", texto: "Fin del bloque: Si hay horas de prácticas (APE)" }],
    })
    expect(notes.get("libre")).toEqual({ before: [{ clave: "formulario:aviso:filas:libre", texto: "↻ fila que se repite por cada una que escriba el docente · Σ se calcula solo" }], after: [] })
    expect(notes.has("fija")).toBe(false)
    expect(isNotice("aviso:fin:con")).toBe(true)
  })

  it("usa la cuadrícula del borrador cuando se la dan", () => {
    const plain = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph" }] }] }] }
    expect(tableNotes(form, names, { libre: plain as never }).has("libre")).toBe(false)
  })
})
