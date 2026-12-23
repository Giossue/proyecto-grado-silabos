import { signal, useSignal } from "@/lib/signal"

export type TemplateGoal = { key: string; label: string }

const goals = signal<TemplateGoal[]>([])

export const setTemplateGoals = (next: TemplateGoal[] | null | undefined): void => {
  goals.value = next ?? []
}

export const useTemplateGoals = (): TemplateGoal[] => useSignal(goals)

export type ConditionDatum = { key: string; label: string; numeric: boolean }

const data = signal<ConditionDatum[]>([])

export const setConditionData = (next: ConditionDatum[] | null | undefined): void => {
  data.value = next ?? []
}

/** The system data «Mostrar solo si…» can look at; they are loaded with the template, before its builder opens. */
export const conditionData = (): ConditionDatum[] => data.value
