import { describe, expect, it } from "vitest"
import type { FormQuestion } from "../schemas/templateForm"
import { isSheetMark, marksOfAnswer, sheetMarks } from "./sheetMarks"
import { splitCellKey } from "./sheetTable"

const question = (tipo: string, opciones: string[]) => ({ clave: "becas", nombre: "¿Tiene beca?", tipo, obligatoria: true, ia_puede_leer: false, ajustes: { opciones } }) as FormQuestion

describe("una X por cada opción, en la hoja de Word", () => {
  it("cada opción de una pregunta tiene la suya", () => {
    for (const tipo of ["opciones", "desplegable", "casillas"]) {
      expect(sheetMarks(question(tipo, ["Sí", "No"]))).toEqual([
        { clave: "becas=Sí", nombre: "¿Tiene beca?: X en «Sí»", opcion: "Sí" },
        { clave: "becas=No", nombre: "¿Tiene beca?: X en «No»", opcion: "No" },
      ])
    }
    expect(sheetMarks({ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ia_puede_leer: false } as FormQuestion)).toEqual([])
  })

  it("se marcan las que el docente eligió", () => {
    expect(marksOfAnswer(question("opciones", ["Sí", "No"]), "No")).toEqual(["becas=No"])
    expect(marksOfAnswer(question("casillas", ["A", "B", "C"]), ["C", "A"])).toEqual(["becas=A", "becas=C"])
    for (const empty of [undefined, null, "", []]) expect(marksOfAnswer(question("opciones", ["Sí", "No"]), empty)).toEqual([])
  })

  it("se reconocen por su clave, también las del sistema", () => {
    expect([isSheetMark("formulario", "becas=Sí"), isSheetMark("sistema", "marca_unidad_basica")]).toEqual([true, true])
    expect([isSheetMark("formulario", "becas"), isSheetMark("formulario", "marca_x"), isSheetMark("sistema", "nombre_docente")]).toEqual([false, false, false])
  })

  it("no se confunde con la celda de una tabla, aunque la opción lleve una barra", () => {
    expect(splitCellKey("becas=N/A")).toBeNull()
    expect(splitCellKey("unidades/acd")).toEqual({ question: "unidades", cell: "acd" })
  })
})
