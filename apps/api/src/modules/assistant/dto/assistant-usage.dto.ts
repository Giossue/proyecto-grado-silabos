import { assistantSpendingFiltersSchema, assistantSpendingSummarySchema, assistantUsageFiltersSchema } from "@silabos/shared/schemas/assistantUsage"
import { createZodDto } from "nestjs-zod"

export class AssistantUsageFiltersDto extends createZodDto(assistantUsageFiltersSchema) {}

export class AssistantSpendingSummaryDto extends createZodDto(assistantSpendingSummarySchema) {}

export class AssistantSpendingFiltersDto extends createZodDto(assistantSpendingFiltersSchema) {}
