// @vitest-environment node
import { PDFDocument } from "pdf-lib"
import { expect, it } from "vitest"
import { pdfPageCount } from "./pdfPageCount"

it("cuenta las páginas en un hilo aparte y rechaza lo que no es un PDF", async () => {
  const pdf = await PDFDocument.create()
  pdf.addPage()
  pdf.addPage()
  expect(await pdfPageCount(await pdf.save())).toBe(2)
  await expect(pdfPageCount(Buffer.from("no soy un pdf"))).rejects.toThrow()
})
