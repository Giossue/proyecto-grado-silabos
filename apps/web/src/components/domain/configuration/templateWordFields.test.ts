import { expect, it } from "vitest"
import { wordFields } from "@/components/domain/configuration/templateWordFields"

it("ofrece los datos del sistema en orden y deja al formulario lo que solo sabe el docente", () => {
  const variable = (key: string, label: string) => ({ key, label, sample: "" })
  const system = [variable("nombre_facultad", "Nombre de la facultad"), variable("formacion_docente", "Formación"), variable("ciclo_asignatura", "Ciclo"), variable("nombre_campus", "Campus"), variable("correquisitos_asignatura", "Correquisitos")]

  expect(wordFields([], system)).toEqual([
    { clave: "sistema:ciclo_asignatura", nombre: "Ciclo" },
    { clave: "sistema:nombre_facultad", nombre: "Nombre de la facultad" },
  ])
})

it("una «Tabla» lleva su dibujo, para ponerla en la hoja", () => {
  const cell = { type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "celda_a", kind: "texto", options: [], value: null } }] }] }
  const table = { type: "table", content: [{ type: "tableRow", content: [cell] }] }
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: {}, table } }] }] }
  const field = (key: string, document: unknown) => ({ id: key, key, label: key, quien_llena: "carrera", content: document })
  const sections = [{ id: "s", key: "s", title: "S", orientation: "portrait", fields: [field("libros", content), field("descripcion", { type: "doc", content: [{ type: "paragraph" }] })] }] as unknown as Parameters<typeof wordFields>[0]

  expect(wordFields(sections, [])).toEqual([
    { clave: "formulario:libros", nombre: "libros", tabla: { columnas: [100], filas: 1, celdas: [{ fila: 0, columna: 0, filas: 1, columnas: 1, renglones: [[{ clave: "libros/celda_a", nombre: "libros" }]] }] } },
    { clave: "formulario:descripcion", nombre: "descripcion" },
  ])
})
