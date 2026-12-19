import { describe, expect, it } from "vitest"
import type { SnapshotSection } from "@/api/reviews"
import { anchorOfSelection, quoteCandidates, writtenText } from "./reviewQuotes"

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
    fields: [{ key: "resultados", label: "", quien_llena: "docente", value: list("Diseña algoritmos eficientes", "Prueba sus programas"), commentable: true }],
  },
]

describe("writtenText", () => {
  it("junta el texto de todos los nodos como la API", () => {
    expect(writtenText(list("Uno", "Dos"))).toBe("Uno Dos")
    expect(writtenText(null)).toBe("")
  })
})

describe("quoteCandidates", () => {
  it("quita viñetas y numeración del PDF y descarta selecciones muy cortas", () => {
    expect(quoteCandidates("•  Diseña\n algoritmos")).toEqual(["• Diseña algoritmos", "Diseña algoritmos"])
    expect(quoteCandidates("1. Prueba sus")).toEqual(["1. Prueba sus", "Prueba sus"])
    expect(quoteCandidates(" a ")).toEqual([])
  })
})

describe("anchorOfSelection", () => {
  it("encuentra el campo del docente que contiene la cita, aunque cambien los espacios", () => {
    expect(anchorOfSelection(sections(), "estudia los\nalgoritmos")).toEqual({ section_key: "datos", field_key: "descripcion", label: "Descripción", quote: "estudia los algoritmos" })
  })

  it("usa el título de la sección si el campo no tiene nombre y quita las viñetas de la cita", () => {
    expect(anchorOfSelection(sections(), "• Diseña algoritmos eficientes • Prueba")).toEqual({ section_key: "unidades", field_key: "resultados", label: "Unidades", quote: "Diseña algoritmos eficientes Prueba" })
  })

  it("ancla sin cita cuando solo coincide sin comillas ni mayúsculas", () => {
    expect(anchorOfSelection(sections(), "«LA ASIGNATURA ESTUDIA»")).toEqual({ section_key: "datos", field_key: "descripcion", label: "Descripción", quote: null })
  })

  it("no ancla el texto de la plantilla ni lo que no está en ningún campo", () => {
    expect(anchorOfSelection(sections(), "Ciencias Administrativas")).toBeNull()
    expect(anchorOfSelection(sections(), "PROGRAMA DE ASIGNATURA")).toBeNull()
  })
})
