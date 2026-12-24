import { librarySettingsBody, notificationSettingsBody, teacherAssistantSettingsBody } from "@silabos/shared/schemas/operationsApi"
import { ALL_INSTRUCTION_PARTS, INSTRUCTION_MAX } from "@silabos/shared/lib/assistantInstructions"
import { ASSISTANT_PROVIDERS, assistantModelIds, assistantReasoningLevels } from "@silabos/shared/lib/assistantProviders"
import { TRUSTED_SITES_MAX } from "@silabos/shared/schemas/operations"
import { createZodDto } from "nestjs-zod"
import { z } from "zod"

export class NotificationSettingsDto extends createZodDto(notificationSettingsBody) {}

export class LibrarySettingsDto extends createZodDto(librarySettingsBody) {}

const trustedSites = z
  .array(z.string())
  .max(TRUSTED_SITES_MAX)
  .optional()
  .describe("Páginas donde el asistente busca en internet (dominios como scielo.org, incluyen sus subdominios). Si falta, se conserva la lista guardada.")

const provider = z.enum(ASSISTANT_PROVIDERS).optional().describe("Qué IA usa el asistente para todo: conversar y leer los documentos. Si falta, se conserva la guardada.")

const model = z.enum(assistantModelIds()).optional().describe("Modelo de esa IA. Si falta o no es suyo, usa el primero de la lista.")

const reasoning = z.enum(assistantReasoningLevels()).optional().describe("Cuánto razona antes de contestar. Cada modelo acepta sus niveles; si falta, usa el habitual del modelo.")

const instructions = z
  .object(Object.fromEntries(ALL_INSTRUCTION_PARTS.map(({ clave, nombre }) => [clave, z.string().max(INSTRUCTION_MAX).optional().describe(nombre)])))
  .optional()
  .describe("Instrucciones del asistente, por parte: las de conversar y, con `ficha_`, las de leer un documento al subirlo. Una parte que falta conserva lo guardado; se guarda solo lo que difiere del texto original.")

export class TeacherAssistantSettingsDto extends createZodDto(teacherAssistantSettingsBody.extend({ trusted_sites: trustedSites, provider, model, reasoning, instructions })) {}
