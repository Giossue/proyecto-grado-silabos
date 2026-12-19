import { describe, expect, it } from "vitest"
import type { SnapshotSection } from "@/api/reviews"
import { commentableFields, fieldTexts, placeFields, stackedSpots } from "./reviewQuotes"

const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

const list = (...items: string[]) => ({
  type: "doc",
  content: [{ type: "bulletList", content: items.map((text) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })) }],
})

const sections = (): SnapshotSection[] => [
  {
    key: "datos",
    title: "Datos generales",
    fields: [
      { key: "facultad", label: "Facultad", quien_llena: "institucional", value: paragraph("Ciencias Administrativas"), commentable: false },
      { key: "descripcion", label: "Descripción", quien_llena: "docente", value: paragraph("La asignatura estudia los algoritmos básicos."), commentable: true },
    ],
  },
  {
    key: "unidades",
    title: "Unidades",
    fields: [{ key: "resultados", label: "", quien_llena: "docente", value: list("Diseña algoritmos", "Prueba sus programas"), commentable: true }],
  },
]

const response = (attrs: Record<string, unknown>) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs }] }] })

describe("fieldTexts", () => {
  it("saca el texto de párrafos, listas, opciones y tablas de respuesta, en orden", () => {
    expect(fieldTexts(list("Uno", "Dos"))).toEqual(["Uno", "Dos"])
    expect(fieldTexts(response({ kind: "una", value: "Matriz", options: [{ const: "Matriz", title: "Matriz" }] }))).toEqual(["Matriz"])
    expect(fieldTexts(response({ kind: "lista", value: ["Primero", "Segundo"] }))).toEqual(["Primero", "Segundo"])
    expect(fieldTexts(response({ kind: "tabla", table: { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [paragraph("Celda")] }] }] } }))).toEqual(["Celda"])
    expect(fieldTexts(null)).toEqual([])
  })
})

describe("commentableFields", () => {
  it("deja solo los campos del docente, con el título de la sección si no tienen nombre", () => {
    expect(commentableFields(sections())).toEqual([
      { id: "datos.descripcion", section_key: "datos", field_key: "descripcion", label: "Descripción", texts: ["La asignatura estudia los algoritmos básicos."] },
      { id: "unidades.resultados", section_key: "unidades", field_key: "resultados", label: "Unidades", texts: ["Diseña algoritmos", "Prueba sus programas"] },
    ])
  })
})

describe("placeFields", () => {
  const pages = [
    [{ text: "FACULTAD", y: 0.1 }, { text: "Ciencias Administrativas", y: 0.12 }, { text: "La asignatura estudia", y: 0.4 }, { text: "los algoritmos básicos.", y: 0.42 }],
    [{ text: "• 1. Diseña", y: 0.2 }, { text: "algoritmos", y: 0.2 }, { text: "• 2. Prueba sus programas", y: 0.25 }],
  ]

  it("ubica cada campo donde empieza su texto en el PDF, aunque el texto venga partido y con viñetas", () => {
    const spots = placeFields(pages, commentableFields(sections()))
    expect(spots.get("datos.descripcion")).toEqual({ page: 1, y: 0.4 })
    expect(spots.get("unidades.resultados")).toEqual({ page: 2, y: 0.2 })
  })

  it("toma el primer texto del campo que aparece después del campo anterior", () => {
    expect(placeFields(pages, [{ id: "a", label: "", texts: ["Ciencias Administrativas"] }, { id: "b", label: "", texts: ["los algoritmos básicos", "La asignatura estudia"] }])).toEqual(
      new Map([["a", { page: 1, y: 0.12 }], ["b", { page: 1, y: 0.4 }]]),
    )
  })

  it("si la respuesta es muy corta o no aparece, busca el nombre del campo; si tampoco está, lo deja fuera", () => {
    expect(placeFields(pages, [{ id: "corto", label: "Facultad", texts: ["Sí"] }, { id: "otro", label: "Otro", texts: ["No está en el documento"] }])).toEqual(new Map([["corto", { page: 1, y: 0.1 }]]))
  })

  it("sigue el orden del formulario: el campo siguiente se busca después de todo el anterior", () => {
    const bibliography = [[
      { text: "Básica", y: 0.1 }, { text: "Autor", y: 0.12 }, { text: "García Rubio", y: 0.14 }, { text: "Calidad de sistemas de información (4a. ed.)", y: 0.14 }, { text: "e-libro", y: 0.14 },
      { text: "Báez Pérez", y: 0.2 }, { text: "e-libro", y: 0.2 },
      { text: "Complementaria", y: 0.5 }, { text: "Piattini Velthuis", y: 0.54 }, { text: "Calidad de sistemas de información (5 ed.)", y: 0.54 }, { text: "e-libro", y: 0.54 },
    ]]
    const spots = placeFields(bibliography, [
      { id: "basica", label: "Básica", texts: ["García Rubio", "Calidad de sistemas de información (4a. ed.)"] },
      { id: "complementaria", label: "Complementaria", texts: ["e-libro", "Calidad de sistemas de información (5 ed.)", "Piattini Velthuis"] },
    ])
    expect(spots).toEqual(new Map([["basica", { page: 1, y: 0.1 }], ["complementaria", { page: 1, y: 0.5 }]]))
  })

  it("pone lado a lado solo los íconos de la misma línea; los de la fila de abajo quedan en su altura", () => {
    const spots = new Map([["a", { page: 1, y: 0.38 }], ["b", { page: 1, y: 0.382 }], ["c", { page: 1, y: 0.4 }], ["d", { page: 2, y: 0.38 }]])
    expect(stackedSpots(spots)).toEqual(new Map([["a", 0], ["b", 1], ["c", 0], ["d", 0]]))
  })
})
