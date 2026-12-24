import { assistantChatFiltersSchema, assistantSpendingFiltersSchema } from "@silabos/shared/schemas/assistantUsage"
import { createZodDto } from "nestjs-zod"

export class AssistantChatFiltersDto extends createZodDto(assistantChatFiltersSchema) {}

export class AssistantSpendingFiltersDto extends createZodDto(assistantSpendingFiltersSchema) {}
