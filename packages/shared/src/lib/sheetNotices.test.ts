import { describe, expect, it } from "vitest"
import type { TemplateForm } from "../schemas/templateForm"
import { isNotice, tableNotes, tableNotices } from "./sheetNotices"

const base = { obligatoria: true }
const asked = (clave: string, rest: object) => ({ ...base, clave, nombre: `Pregunta ${clave}`, ...rest })
const table = (clave: string, opciones: string[]) => asked(clave, { tipo: "tabla", ajustes: { cuadricula: { type: "table", content: [] } }, mostrar_si: { pregunta: "tiene", opciones } })
const notices = (...shown: string[][]) => {
  const source = asked("tiene", { tipo: "desplegable", ajustes: { opciones: ["Sí", "No"] } })
  const form = { secciones: [{ clave: "s", titulo: "S", preguntas: [source, ...shown.map((opciones, index) => table(`t${index}`, opciones)), asked("suelta", { tipo: "tabla", ajustes: {} })] }] } as unknown as TemplateForm
  return [...tableNotices(form)].map(([key, { clave, texto }]) => [key, clave, texto])
}

describe("tableNotices", () => {
  it("name the question and its options when a table comes out only for some answers, and say nothing of a table that always comes out", () => {
    expect(notices(["Sí", "No"])).toEqual([["t0", "formulario:aviso:t0", "Si «Pregunta tiene» es «Sí» o «No»"]])
    expect(notices(["Sí"], ["No"])).toEqual([
      ["t0", "formulario:aviso:t0", "Si «Pregunta tiene» es «Sí»"],
      ["t1", "formulario:aviso:t1", "Si «Pregunta tiene» es «No»"],
    ])
    expect(isNotice("aviso:t0")).toBe(true)
    expect(isNotice("horas_practicas")).toBe(false)
  })

  it("read the rules of a condition with several rules, joined by «y» or «o»", () => {
    const form = {
      secciones: [
        {
          clave: "s",
          titulo: "S",
          preguntas: [
            asked("nota", { tipo: "numero" }),
            asked("nombre", { tipo: "corta" }),
            { ...asked("t", { tipo: "tabla", ajustes: { cuadricula: { type: "table", content: [] } } }), condiciones: { union: "y", reglas: [{ pregunta: "nota", prueba: "mayor", valor: "7" }, { pregunta: "nombre", prueba: "contiene", valor: "ana" }] } },
          ],
        },
      ],
    } as unknown as TemplateForm
    expect(tableNotices(form).get("t")?.texto).toBe("Si «Pregunta nota» es mayor que «7» y «Pregunta nombre» contiene «ana»")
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
          asked("tiene", { tipo: "desplegable", ajustes: { opciones: ["Sí", "No"] } }),
          { ...asked("con", { tipo: "tabla", ajustes: { cuadricula: repeating } }), mostrar_si: { pregunta: "tiene", opciones: ["Sí"] } },
          asked("libre", { tipo: "tabla", ajustes: { cuadricula: repeating } }),
          asked("fija", { tipo: "tabla", ajustes: { cuadricula: { type: "table", content: [] } } }),
        ],
      },
    ],
  } as unknown as TemplateForm

  it("abre y cierra el bloque condicional y explica los signos de la tabla", () => {
    const notes = tableNotes(form)
    expect(notes.get("con")).toEqual({
      before: [
        { clave: "formulario:aviso:con", texto: "Si «Pregunta tiene» es «Sí»" },
        { clave: "formulario:aviso:filas:con", texto: "↻ fila que se repite por cada una que escriba el docente · Σ se calcula solo" },
      ],
      after: [{ clave: "formulario:aviso:fin:con", texto: "Fin del bloque: Si «Pregunta tiene» es «Sí»" }],
    })
    expect(notes.get("libre")).toEqual({ before: [{ clave: "formulario:aviso:filas:libre", texto: "↻ fila que se repite por cada una que escriba el docente · Σ se calcula solo" }], after: [] })
    expect(notes.has("fija")).toBe(false)
    expect(isNotice("aviso:fin:con")).toBe(true)
  })

  it("nombra el dato del sistema de la condición", () => {
    const conditioned = { ...asked("con", { tipo: "tabla", ajustes: { cuadricula: repeating } }), condiciones: { union: "y", reglas: [{ dato: "horas_practicas", prueba: "mayor", valor: "0" }] } }
    const own = { secciones: [{ clave: "s", titulo: "S", preguntas: [conditioned] }] } as unknown as TemplateForm
    expect(tableNotes(own, {}, { horas_practicas: "Horas de prácticas (APE)" }).get("con")!.before[0]!.texto).toBe("Si «Horas de prácticas (APE)» es mayor que «0»")
  })

  it("usa la cuadrícula del borrador cuando se la dan", () => {
    const plain = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph" }] }] }] }
    expect(tableNotes(form, { libre: plain as never }).has("libre")).toBe(false)
  })
})
