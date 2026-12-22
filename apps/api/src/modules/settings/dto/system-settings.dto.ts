import { librarySettingsBody, notificationSettingsBody, teacherAssistantSettingsBody } from "@silabos/shared/schemas/operationsApi"
import { INSTRUCTION_MAX, INSTRUCTION_PARTS } from "@silabos/shared/lib/assistantInstructions"
import { ASSISTANT_PROVIDERS } from "@silabos/shared/lib/assistantProviders"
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

const instructions = z
  .object(Object.fromEntries(INSTRUCTION_PARTS.map(({ clave, nombre }) => [clave, z.string().max(INSTRUCTION_MAX).optional().describe(nombre)])))
  .optional()
  .describe("Instrucciones del asistente, por parte. Una parte que falta conserva lo guardado; se guarda solo lo que difiere del texto original.")

export class TeacherAssistantSettingsDto extends createZodDto(teacherAssistantSettingsBody.extend({ trusted_sites: trustedSites, provider: provider, instructions })) {}
