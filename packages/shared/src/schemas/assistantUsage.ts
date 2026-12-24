import { z } from "zod"
import { CHAT_STATES } from "../lib/assistantChatState"
import { is, nullableField } from "./fields"
import { ASSISTANT_CHAT_SORTS, ASSISTANT_SPENDING_SORTS, sortFields } from "./listSort"

export const SPENDING_GROUPS = ["uso", "periodo", "facultad", "carrera", "docente", "modelo"] as const

export type SpendingGroup = (typeof SPENDING_GROUPS)[number]

export const DEFAULT_SPENDING_GROUP: SpendingGroup = "uso"

const filters = {
  q: nullableField("búsqueda", [is.string(), is.max(120)]),
  period: nullableField("período", [is.uuid()]),
  faculty: nullableField("facultad", [is.uuid()]),
  career: nullableField("carrera", [is.uuid()]),
  teacher: nullableField("docente", [is.uuid()]),
  state: nullableField("estado", [is.string(), is.oneOf(CHAT_STATES)]),
}

export const assistantChatFiltersSchema = z.object({ ...filters, ...sortFields(ASSISTANT_CHAT_SORTS) })

export const assistantSpendingFiltersSchema = z.object({
  ...filters,
  group: nullableField("agrupación", [is.string(), is.oneOf(SPENDING_GROUPS)]),
  ...sortFields(ASSISTANT_SPENDING_SORTS),
})

export const spendingGroupFrom = (value: unknown): SpendingGroup => SPENDING_GROUPS.find((group) => group === value) ?? DEFAULT_SPENDING_GROUP
