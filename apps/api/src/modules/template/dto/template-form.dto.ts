import { createZodDto } from "nestjs-zod"
import { templateFormBody } from "../../../server/configuration/templateFormRoutes"

export class TemplateFormBodyDto extends createZodDto(templateFormBody) {}
