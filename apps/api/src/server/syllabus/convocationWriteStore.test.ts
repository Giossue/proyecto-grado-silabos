import { describe, expect, it } from "vitest"
import { HttpFailure } from "../http/failures"
import { fakeDb } from "../shared/testing"
import { institutionalTemplateProblem, templateHasDocument } from "./convocationWriteStore"
import { TEMPLATE_WITHOUT_DOCUMENT, TEMPLATE_WITHOUT_QUESTIONS } from "./processes"

const TEMPLATE = "0195e7a0-0000-7000-8000-0000000000aa"
const QUESTION = { clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ia_puede_leer: false }

function stored(preguntas: unknown[], document: boolean) {
  const form = JSON.stringify({ secciones: [{ clave: "datos", titulo: "Datos", preguntas }] })
  return fakeDb((query) => {
    if (query.text.includes("documento_archivo_id is not null")) return document ? [{ plantilla_id: TEMPLATE }] : []
    return [{ id: TEMPLATE, modifiedAt: null, definition: "{}", form }]
  }).db
}

describe("the template a syllabus process needs", () => {
  it("is ready with at least one question and a saved Word document", async () => {
    expect(await institutionalTemplateProblem(stored([QUESTION], true), "process")).toBeNull()
  })

  it("is not ready without questions, even with sections and a document", async () => {
    expect(await institutionalTemplateProblem(stored([], true), "process")).toBe(TEMPLATE_WITHOUT_QUESTIONS)
  })

  it("is not ready without its Word document", async () => {
    expect(await institutionalTemplateProblem(stored([QUESTION], false), "process")).toBe(TEMPLATE_WITHOUT_DOCUMENT)
    expect([await templateHasDocument(stored([QUESTION], false)), await templateHasDocument(stored([QUESTION], true))]).toEqual([false, true])
  })

  it("has to exist", async () => {
    await expect(institutionalTemplateProblem(fakeDb(() => []).db, "process")).rejects.toBeInstanceOf(HttpFailure)
  })
})
