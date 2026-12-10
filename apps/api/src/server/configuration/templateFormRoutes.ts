import { templateDocumentSchema, templateFormSchema, validateDocument } from "@silabos/shared/schemas/templateForm"
import { z } from "zod"
import { MODELS } from "../http/models"
import { apiJson, validationError } from "../http/responses"
import { modelNotFound } from "../http/router"
import { validateSchema } from "../http/schemaValidation"
import { isRecord, phpString } from "./phpValues"
import { variableCatalog, type SyllabusTemplate } from "./templatePresentation"
import { PROCESS_LOCK_REASON } from "./templateProvisioner"
import type { TemplateFormStore } from "./templateFormStore"

export const templateFormBody = z.object({ formulario: templateFormSchema })
export const templateDocumentBody = z.object({ documento: templateDocumentSchema })

export const FORM_SAVED = "Formulario guardado."
export const DOCUMENT_SAVED = "Documento guardado."

export type TemplateFormDeps = { forms: TemplateFormStore; templateLocked: () => Promise<boolean> }

export type SystemVariable = { clave: string; nombre: string }

export function systemVariables(template: SyllabusTemplate): SystemVariable[] {
  return variableCatalog(template.definition).map(({ key, label }) => ({ clave: key, nombre: phpString(label) || key }))
}

async function jsonInput(request: Request): Promise<Record<string, unknown>> {
  try {
    const decoded: unknown = JSON.parse(await request.text())
    return isRecord(decoded) ? decoded : {}
  } catch {
    return {}
  }
}

async function processLock(deps: TemplateFormDeps): Promise<Response | null> {
  return (await deps.templateLocked()) ? validationError({ process: [PROCESS_LOCK_REASON] }) : null
}

export async function templateFormOf(template: SyllabusTemplate, forms: TemplateFormStore): Promise<Response> {
  const parts = await forms.parts(template.id)
  if (parts === null) return modelNotFound(MODELS.template, template.id)
  return apiJson({ formulario: parts.formulario, documento: parts.documento, variables_sistema: systemVariables(template) })
}

export async function saveTemplateFormOf(request: Request, template: SyllabusTemplate, deps: TemplateFormDeps): Promise<Response> {
  const { data, errors } = await validateSchema(templateFormBody, await jsonInput(request))
  if (errors !== null) return validationError(errors)
  const locked = await processLock(deps)
  if (locked !== null) return locked
  const saved = await deps.forms.transaction((tx) => tx.saveForm(template.id, data.formulario))
  if (saved === null) return modelNotFound(MODELS.template, template.id)
  return apiJson({ message: FORM_SAVED, formulario: saved })
}

export async function saveTemplateDocumentOf(request: Request, template: SyllabusTemplate, deps: TemplateFormDeps): Promise<Response> {
  const { data, errors } = await validateSchema(templateDocumentBody, await jsonInput(request))
  if (errors !== null) return validationError(errors)
  const locked = await processLock(deps)
  if (locked !== null) return locked
  return deps.forms.transaction(async (tx) => {
    const stored = await tx.lockedForm(template.id)
    if (stored === null) return modelNotFound(MODELS.template, template.id)
    const form = templateFormSchema.safeParse(stored)
    const keys = systemVariables(template).map((variable) => variable.clave)
    const problems = validateDocument(data.documento, form.success ? form.data : { secciones: [] }, keys)
    if (problems.length > 0) return validationError({ documento: problems })
    return apiJson({ message: DOCUMENT_SAVED, documento: await tx.saveDocument(template.id, data.documento) })
  })
}
