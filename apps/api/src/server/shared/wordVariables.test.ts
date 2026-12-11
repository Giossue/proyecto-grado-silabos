import { describe, expect, it } from "vitest"
import JSZip from "jszip"
import { fakeDb } from "./testing"
import { wordVariablesOn } from "./wordVariables"

const control = (clave: string) => `<w:sdt><w:sdtPr><w:tag w:val='{"clave":"${clave}"}'/></w:sdtPr><w:sdtContent><w:p/></w:sdtContent></w:sdt>`

async function docx(...claves: string[]): Promise<Buffer> {
  const zip = new JSZip()
  zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${claves.map(control).join("")}</w:body></w:document>`)
  return zip.generateAsync({ type: "nodebuffer" })
}

function storageOf(files: Record<string, Buffer>) {
  const opened: string[] = []
  return { opened, storage: () => ({ exists: async (_disk: string, path: string) => path in files, get: async (_disk: string, path: string) => (opened.push(path), files[path]!) }) }
}

const dbOf = (id: string) => fakeDb(() => [{ id, disk: "private", path: `${id}.docx` }]).db

describe("wordVariablesOn", () => {
  it("are the system fields of the stored Word document, read once per file", async () => {
    const { storage, opened } = storageOf({ "uno.docx": await docx("sistema:fecha_entrega", "formulario:tema"), "dos.docx": await docx("sistema:materia") })

    expect(await wordVariablesOn(dbOf("uno"), storage)).toEqual(new Set(["fecha_entrega"]))
    expect(await wordVariablesOn(dbOf("uno"), storage)).toEqual(new Set(["fecha_entrega"]))
    expect(await wordVariablesOn(dbOf("dos"), storage)).toEqual(new Set(["materia"]))
    expect(opened).toEqual(["uno.docx", "dos.docx"])
  })

  it("are none without a document or without its file", async () => {
    const { storage } = storageOf({})

    expect(await wordVariablesOn(fakeDb(() => []).db, storage)).toEqual(new Set())
    expect(await wordVariablesOn(dbOf("perdido"), storage)).toEqual(new Set())
  })
})
