import { createZodDto } from "nestjs-zod"
import { templateDocumentBody, templateFormBody } from "../../../server/configuration/templateFormRoutes"

export class TemplateFormBodyDto extends createZodDto(templateFormBody) {}

export class TemplateDocumentBodyDto extends createZodDto(templateDocumentBody) {}
