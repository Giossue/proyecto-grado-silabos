// @vitest-environment node
import JSZip from "jszip"
import { describe, expect, it, vi } from "vitest"
import { cachedPdf, cachedPdfPath, docxFingerprint, PDF_CACHE_DISK, previewOwnerOf, previewPeriodFolder, type PdfCacheStorage } from "./pdfCache"

const word = async (text: string, date: Date): Promise<Buffer> => {
  const zip = new JSZip()
  zip.file("word/document.xml", `<w:document>${text}</w:document>`, { date })
  zip.file("[Content_Types].xml", "<Types/>", { date })
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" })
}

const memory = (): PdfCacheStorage & { files: Map<string, Buffer> } => {
  const files = new Map<string, Buffer>()
  return {
    files,
    exists: async (disk, path) => files.has(`${disk}/${path}`),
    get: async (disk, path) => {
      const found = files.get(`${disk}/${path}`)
      if (found === undefined) throw new Error("no existe")
      return found
    },
    put: async (disk, path, contents) => {
      files.set(`${disk}/${path}`, Buffer.from(contents))
    },
    deleteDirectory: async (disk, path) => {
      for (const key of [...files.keys()]) if (key.startsWith(`${disk}/${path}/`)) files.delete(key)
    },
  }
}

describe("docxFingerprint", () => {
  it("da la misma huella para el mismo contenido aunque el Word se haya armado en otro momento", async () => {
    const first = await word("Hola", new Date("2026-01-01T10:00:00Z"))
    const later = await word("Hola", new Date("2026-06-01T18:30:00Z"))
    expect(first.equals(later)).toBe(false)
    expect(await docxFingerprint(first)).toBe(await docxFingerprint(later))
  })

  it("cambia si cambia el contenido", async () => {
    const date = new Date("2026-01-01T10:00:00Z")
    expect(await docxFingerprint(await word("Hola", date))).not.toBe(await docxFingerprint(await word("Chao", date)))
  })
})

describe("cachedPdf", () => {
  it("convierte la primera vez, guarda el PDF y las siguientes lo recupera sin convertir", async () => {
    const storage = memory()
    const convert = vi.fn(async () => Buffer.from("%PDF-uno"))
    const docx = await word("Sílabo", new Date("2026-01-01T10:00:00Z"))

    expect((await cachedPdf(docx, convert, storage)).toString()).toBe("%PDF-uno")
    expect(storage.files.has(`${PDF_CACHE_DISK}/${cachedPdfPath(await docxFingerprint(docx))}`)).toBe(true)
    const again = await word("Sílabo", new Date("2026-03-01T10:00:00Z"))
    expect((await cachedPdf(again, convert, storage)).toString()).toBe("%PDF-uno")
    expect(convert).toHaveBeenCalledOnce()
  })

  it("si el bucket falla, igual devuelve el PDF convertido", async () => {
    const storage: PdfCacheStorage = {
      exists: async () => {
        throw new Error("sin bucket")
      },
      get: async () => {
        throw new Error("sin bucket")
      },
      put: async () => {
        throw new Error("sin bucket")
      },
    }
    const docx = await word("Sílabo", new Date("2026-01-01T10:00:00Z"))
    expect((await cachedPdf(docx, async () => Buffer.from("%PDF-dos"), storage)).toString()).toBe("%PDF-dos")
  })
})

describe("carpeta de la vista previa", () => {
  const context = {
    career: { name: "Software", faculty: "Ciencias Administrativas, Gestión Empresarial e Informática" },
    subject: { name: "Algoritmos y Lógica de Programación" },
    parallel: { code: "A" },
    scheduled_subject: { period: "ENERO-MAYO 2027" },
  }

  it("guarda cada PDF en la carpeta de su sílabo, con nombres que se leen: periodo, facultad, carrera y materia-paralelo", async () => {
    const storage = memory()
    const docx = await word("Sílabo", new Date("2026-01-01T10:00:00Z"))
    await cachedPdf(docx, async () => Buffer.from("%PDF"), storage, previewOwnerOf(context))

    expect([...storage.files.keys()]).toEqual([
      `${PDF_CACHE_DISK}/vistas-previas/enero-mayo-2027/ciencias-administrativas-gestion-empresarial-e-informatica/software/algoritmos-y-logica-de-programacion-a/${await docxFingerprint(docx)}.pdf`,
    ])
    expect(previewPeriodFolder("ENERO-MAYO 2027")).toBe("vistas-previas/enero-mayo-2027")
  })

  it("al guardar una vista nueva borra las anteriores de ese sílabo y deja las de otros", async () => {
    const storage = memory()
    const date = new Date("2026-01-01T10:00:00Z")
    const other = { ...context, parallel: { code: "B" } }
    const first = await word("uno", date)
    const second = await word("dos", date)
    await cachedPdf(first, async () => Buffer.from("%PDF-1"), storage, previewOwnerOf(context))
    await cachedPdf(await word("otro", date), async () => Buffer.from("%PDF-B"), storage, previewOwnerOf(other))
    await cachedPdf(second, async () => Buffer.from("%PDF-2"), storage, previewOwnerOf(context))

    const keys = [...storage.files.keys()]
    const firstName = `${await docxFingerprint(first)}.pdf`
    const secondName = `${await docxFingerprint(second)}.pdf`
    expect(keys).toHaveLength(2)
    expect(keys.some((key) => key.includes("programacion-a/") && key.endsWith(secondName))).toBe(true)
    expect(keys.some((key) => key.endsWith(firstName))).toBe(false)
    expect(keys.some((key) => key.includes("programacion-b/"))).toBe(true)
  })

  it("sin periodo o sin materia no hay dueño y la copia queda en la raíz de vistas-previas", () => {
    expect(previewOwnerOf({ ...context, subject: {} })).toBeNull()
    expect(previewOwnerOf(null)).toBeNull()
    expect(cachedPdfPath("abc")).toBe("vistas-previas/abc.pdf")
  })
})
