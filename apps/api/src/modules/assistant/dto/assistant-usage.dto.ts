import { assistantChatFiltersSchema, assistantSpendingFiltersSchema, assistantSpendingSummarySchema } from "@silabos/shared/schemas/assistantUsage"
import { createZodDto } from "nestjs-zod"

export class AssistantChatFiltersDto extends createZodDto(assistantChatFiltersSchema) {}

export class AssistantSpendingSummaryDto extends createZodDto(assistantSpendingSummarySchema) {}

export class AssistantSpendingFiltersDto extends createZodDto(assistantSpendingFiltersSchema) {}
