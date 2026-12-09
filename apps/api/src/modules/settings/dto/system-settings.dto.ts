import { librarySettingsBody, notificationSettingsBody, teacherAssistantSettingsBody } from "@silabos/shared/schemas/operationsApi"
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

export class TeacherAssistantSettingsDto extends createZodDto(teacherAssistantSettingsBody.extend({ trusted_sites: trustedSites })) {}
