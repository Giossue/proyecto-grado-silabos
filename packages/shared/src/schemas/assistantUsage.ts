import { z } from "zod"
import { CHAT_STATES } from "../lib/assistantChatState"
import { is, nullableField } from "./fields"
import { ASSISTANT_CHAT_SORTS, ASSISTANT_SPENDING_SORTS, sortFields } from "./listSort"

export const SPENDING_GROUPS = ["carrera", "facultad", "periodo", "docente", "modelo"] as const

export type SpendingGroup = (typeof SPENDING_GROUPS)[number]

export const DEFAULT_SPENDING_GROUP: SpendingGroup = "carrera"

export const SPENDING_RANGES = ["7", "30", "90", "todo"] as const

export type SpendingRange = (typeof SPENDING_RANGES)[number]

export const DEFAULT_SPENDING_RANGE: SpendingRange = "30"

const filters = {
  q: nullableField("búsqueda", [is.string(), is.max(120)]),
  period: nullableField("período", [is.uuid()]),
  faculty: nullableField("facultad", [is.uuid()]),
  career: nullableField("carrera", [is.uuid()]),
  teacher: nullableField("docente", [is.uuid()]),
  state: nullableField("estado", [is.string(), is.oneOf(CHAT_STATES)]),
}

export const assistantChatFiltersSchema = z.object({ ...filters, ...sortFields(ASSISTANT_CHAT_SORTS) })

const spendingFilters = { range: nullableField("días", [is.string(), is.oneOf(SPENDING_RANGES)]) }

export const assistantSpendingSummarySchema = z.object(spendingFilters)

export const assistantSpendingFiltersSchema = z.object({
  ...spendingFilters,
  group: nullableField("agrupación", [is.string(), is.oneOf(SPENDING_GROUPS)]),
  ...sortFields(ASSISTANT_SPENDING_SORTS),
})

export const spendingRangeFrom = (value: unknown): SpendingRange => SPENDING_RANGES.find((range) => range === value) ?? DEFAULT_SPENDING_RANGE

export const spendingGroupFrom = (value: unknown): SpendingGroup => SPENDING_GROUPS.find((group) => group === value) ?? DEFAULT_SPENDING_GROUP
