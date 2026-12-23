import { expect, it } from "vitest"
import { wordFields } from "@/components/domain/configuration/templateWordFields"

const LOGO = { clave: "sistema:logo_facultad", nombre: "Logo de la facultad", imagen: { origen: "/plantilla/logo-facultad.png", marca: "logo_facultad", ancho: 5, alto: 1.5 } }

it("ofrece los datos del sistema en orden y deja al formulario lo que solo sabe el docente", () => {
  const variable = (key: string, label: string) => ({ key, label, sample: "" })
  const system = [variable("nombre_facultad", "Nombre de la facultad"), variable("formacion_docente", "Formación"), variable("ciclo_asignatura", "Ciclo"), variable("nombre_campus", "Campus"), variable("correquisitos_asignatura", "Correquisitos")]

  expect(wordFields([], system)).toEqual([
    { clave: "sistema:ciclo_asignatura", nombre: "Ciclo" },
    LOGO,
    { clave: "sistema:nombre_facultad", nombre: "Nombre de la facultad" },
  ])
})

it("una marca se ve como una X en la hoja: las del sistema y una por cada opción de una pregunta", () => {
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }], value: null } }] }] }
  const sections = [{ id: "s", key: "s", title: "S", orientation: "portrait", fields: [{ id: "becas", key: "becas", label: "Becas", quien_llena: "carrera", content }] }] as unknown as Parameters<typeof wordFields>[0]

  expect(wordFields(sections, [{ key: "marca_unidad_basica", label: "Marca de unidad básica", sample: "" }])).toEqual([
    { clave: "formulario:becas", nombre: "Becas", seccion: "S" },
    { clave: "formulario:becas=Sí", nombre: "Becas: X en «Sí»", seccion: "S", texto: "X" },
    { clave: "formulario:becas=No", nombre: "Becas: X en «No»", seccion: "S", texto: "X" },
    LOGO,
    { clave: "sistema:marca_unidad_basica", nombre: "Marca de unidad básica", texto: "X" },
  ])
})

it("una «Tabla» lleva su dibujo, para ponerla en la hoja", () => {
  const cell = { type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "celda_a", kind: "texto", options: [], value: null } }] }] }
  const table = { type: "table", content: [{ type: "tableRow", content: [cell] }] }
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: {}, table } }] }] }
  const field = (key: string, document: unknown) => ({ id: key, key, label: key, quien_llena: "carrera", content: document })
  const sections = [{ id: "s", key: "s", title: "S", orientation: "portrait", fields: [field("libros", content), field("descripcion", { type: "doc", content: [{ type: "paragraph" }] })] }] as unknown as Parameters<typeof wordFields>[0]

  expect(wordFields(sections, [])).toEqual([
    {
      clave: "formulario:libros",
      nombre: "libros",
      seccion: "S",
      tabla: { columnas: [100], filas: 1, celdas: [{ fila: 0, columna: 0, filas: 1, columnas: 1, renglones: [[{ clave: "libros/celda_a", nombre: "libros" }]] }] },
      tipos: {},
    },
    { clave: "formulario:descripcion", nombre: "descripcion", seccion: "S" },
    LOGO,
  ])
})

it("una «Tabla» con filas que se repiten lleva el letrero que explica sus signos", () => {
  const row = { type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [{ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "tema", kind: "texto", options: [], value: null } }] }] }] }
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: {}, table: { type: "table", content: [row] } } }] }] }
  const sections = [{ id: "s", key: "s", title: "S", orientation: "portrait", fields: [{ id: "unidades", key: "unidades", label: "Unidades", quien_llena: "carrera", content }] }] as unknown as Parameters<typeof wordFields>[0]

  expect(wordFields(sections, [])[0]).toMatchObject({ leyenda: { clave: "formulario:aviso:filas:unidades", texto: "↻ fila que se repite por cada una que escriba el docente" }, tipos: { "unidades/tema": "repite" } })
})

it("una «Tabla» que depende de un dato del sistema lo nombra en su letrero", () => {
  const table = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "text", text: "10 PUNTOS" }] }] }] }] }
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: {}, table } }] }] }
  const show_if = { response: "sistema:horas_practicas", options: [], union: "o", rules: [{ response: "sistema:horas_practicas", test: "mayor", value: "0" }] }
  const sections = [{ id: "s", key: "s", title: "S", orientation: "portrait", fields: [{ id: "con", key: "con", label: "Con prácticas", quien_llena: "carrera", content, show_if }] }] as unknown as Parameters<typeof wordFields>[0]

  expect(wordFields(sections, [{ key: "horas_practicas", label: "Horas de prácticas (APE)", sample: "16" }])[0]!.aviso).toEqual({ clave: "formulario:aviso:con", texto: "Si «Horas de prácticas (APE)» es mayor que «0»" })
})
