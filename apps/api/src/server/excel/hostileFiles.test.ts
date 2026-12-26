// @vitest-environment node
import JSZip from "jszip"
import { describe, expect, it } from "vitest"
import { decimalString } from "../academic/careerWrites"
import { CFB_SIGNATURE, readCfb } from "../files/cfb"
import { detectMimeType } from "../files/mimeType"
import { zipEntries, zipRead } from "../files/zip"
import { readImportRows, TOO_MANY_COLUMNS, UNREADABLE } from "./spreadsheetReader"

const RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const book = async (sheet: string): Promise<Buffer> => {
  const zip = new JSZip()
  zip.file("xl/workbook.xml", `<workbook xmlns:r="${RELS}"><sheets><sheet name="a" sheetId="1" r:id="r1"/></sheets></workbook>`)
  zip.file("xl/_rels/workbook.xml.rels", `<Relationships><Relationship Id="r1" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`)
  zip.file("xl/worksheets/sheet1.xml", `<worksheet><sheetData>${sheet}</sheetData></worksheet>`)
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" })
}
const read = (bytes: Buffer) => () => readImportRows(bytes, { nombre: "Nombre" })
const cell = (text: string) => `<c r="A1" t="inlineStr"><is><t>${text}</t></is></c>`

describe("archivos preparados para trabar el servidor", () => {
  it("un archivo normal se sigue leyendo", async () => {
    expect(await book(`<row r="1" spans="1:1">${cell("Nombre")}</row><row r="2"><c r="A2" t="inlineStr"><is><t>Ana</t></is></c></row>`).then((bytes) => read(bytes)())).toEqual([{ line: 2, values: { nombre: "Ana" } }])
  })

  it("no reserva millones de columnas ni acepta una celda gigante", async () => {
    expect(read(await book(`<row r="1" spans="1:4000000000">${cell("Nombre")}</row>`))).toThrow(TOO_MANY_COLUMNS)
    expect(read(await book('<row r="1"><c r="ZZZZZZ1"><v>1</v></c></row>'))).toThrow(UNREADABLE)
    expect(read(await book(`<row r="1">${cell("a,".repeat(20_000))}</row>`))).toThrow(UNREADABLE)
  })

  it("no abre más de lo que el archivo dice pesar", async () => {
    const bytes = await new JSZip().file("a", Buffer.alloc(5_000_000)).generateAsync({ type: "nodebuffer", compression: "DEFLATE" })
    const [entry] = zipEntries(bytes)
    expect(zipRead(bytes, entry!)).toHaveLength(5_000_000)
    expect(() => zipRead(bytes, { ...entry!, size: 10 })).toThrow("Entrada dañada.")
  })

  it("una cabecera OLE falsa se rechaza al instante", () => {
    const bytes = Buffer.alloc(4096)
    CFB_SIGNATURE.copy(bytes)
    bytes.writeUInt16LE(9, 0x1e)
    bytes.writeUInt16LE(6, 0x20)
    bytes.writeUInt32LE(0xffffff, 0x2c)
    expect(() => readCfb(bytes)).toThrow("Tabla de sectores")
    expect(detectMimeType(bytes)).toBe("application/x-ole-storage")
  })

  it("un número con un exponente enorme no se calcula", () => {
    expect(decimalString("1e-999999999")).toBe("0.00")
    expect(decimalString("1e999999999")).toBe("1e999999999")
    expect(decimalString("12.345")).toBe("12.35")
  })
})
