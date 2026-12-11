import { apiJson, validationError } from "../http/responses"
import { officialDefinition } from "./officialTemplate"
import type { TemplateDefinition } from "./templateRuntime"

export const PROCESS_LOCK_REASON = "Proceso activo"
export const TEMPLATE_EXISTS = "La plantilla institucional ya existe. Edítela en lugar de crear otra."
export const TEMPLATE_CREATED = "Plantilla vacía creada."

export interface TemplateProvisionStore {
  templateLocked(): Promise<boolean>
  createTemplate(templateId: string, definition: TemplateDefinition): Promise<boolean>
}

export type TemplateProvisionDeps = { provision: TemplateProvisionStore; newTemplateId: () => string }

export async function createTemplateOf({ provision, newTemplateId }: TemplateProvisionDeps): Promise<Response> {
  if (await provision.templateLocked()) return validationError({ process: [PROCESS_LOCK_REASON] })
  const id = newTemplateId()
  if (!(await provision.createTemplate(id, officialDefinition()))) return validationError({ template: [TEMPLATE_EXISTS] })
  return apiJson({ message: TEMPLATE_CREATED, template_id: id }, 201)
}
