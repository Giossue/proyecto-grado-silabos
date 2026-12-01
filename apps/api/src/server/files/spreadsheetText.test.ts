// @vitest-environment node
import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"
import { spreadsheetPages } from "./spreadsheetText"

describe("reading the text of a workbook", () => {
  it("returns one page per sheet with the full text of each filled cell", async () => {
    const workbook = new ExcelJS.Workbook()
    const labs = workbook.addWorksheet("Laboratorios")
    labs.columns = [{ width: 8 }, { width: 8 }]
    labs.addRow(["Laboratorio", "Capacidad"])
    labs.addRow(["Laboratorio de Inteligencia Artificial", "25   puestos"])
    labs.addRow([])
    workbook.addWorksheet("Vacía")
    const content = Buffer.from(await workbook.xlsx.writeBuffer())

    expect(await spreadsheetPages(content)).toEqual(["Hoja: Laboratorios\nLaboratorio | Capacidad\nLaboratorio de Inteligencia Artificial | 25 puestos", ""])
  })
})
