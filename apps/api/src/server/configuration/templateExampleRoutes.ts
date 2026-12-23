import { z } from "zod"
import { convertFile, converterEnabled, converterSettings } from "../documents/pdfConverter"
import { filledSnapshot } from "../documents/syllabusRenderer"
import { MODELS } from "../http/models"
import { apiJson, jsonError, validationError } from "../http/responses"
import { modelNotFound } from "../http/router"
import { validateSchema } from "../http/schemaValidation"
import { storedForm } from "./formTemplate"
import { exampleCases, exampleSnapshot } from "./templateExample"
import { PREVIEW_FAILED } from "./templateEditorRoutes"
import { DOCUMENT_NAME, jsonInput, NO_DOCUMENT, pdfResponse, storedDocument, type TemplateDocumentDeps } from "./templateFormRoutes"
import type { SyllabusTemplate } from "./templatePresentation"

const EXAMPLE_PDF_NAME = "documento-plantilla-ejemplo.pdf"

export const exampleBody = z.object({ casos: z.record(z.string(), z.string(), "Los casos no son válidos").default({}) })

type ExampleDeps = Pick<TemplateDocumentDeps, "forms" | "storage">

export async function templateExampleCasesOf(template: SyllabusTemplate, deps: Pick<TemplateDocumentDeps, "forms">): Promise<Response> {
  const parts = await deps.forms.parts(template.id)
  if (parts === null) return modelNotFound(MODELS.template, template.id)
  return apiJson({ casos: exampleCases(storedForm(parts.formulario), template) })
}

export async function templateExamplePdfOf(request: Request, template: SyllabusTemplate, deps: ExampleDeps): Promise<Response> {
  const { data, errors } = await validateSchema(exampleBody, await jsonInput(request))
  if (errors !== null) return validationError(errors)
  const parts = await deps.forms.parts(template.id)
  if (parts === null) return modelNotFound(MODELS.template, template.id)
  const bytes = await storedDocument(parts.documento, deps.storage)
  if (bytes === null) return jsonError(404, NO_DOCUMENT)
  const settings = converterSettings()
  if (!converterEnabled(settings)) return jsonError(503, PREVIEW_FAILED)
  try {
    const docx = await filledSnapshot(bytes, exampleSnapshot(template, storedForm(parts.formulario), data.casos), null)
    return pdfResponse(await convertFile(docx, DOCUMENT_NAME, settings, undefined, "Formato de sílabo con ejemplo"), EXAMPLE_PDF_NAME)
  } catch (error) {
    console.warn("No se pudo convertir a PDF el documento de ejemplo de la plantilla.", { error: error instanceof Error ? error.message : String(error) })
    return jsonError(503, PREVIEW_FAILED)
  }
}
