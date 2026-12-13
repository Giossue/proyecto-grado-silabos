import { signal, useSignal } from "@/lib/signal"

export type TemplateGoal = { key: string; label: string }

const goals = signal<TemplateGoal[]>([])

export const setTemplateGoals = (next: TemplateGoal[] | null | undefined): void => {
  goals.value = next ?? []
}

export const useTemplateGoals = (): TemplateGoal[] => useSignal(goals)

const afterApproval = signal<string[]>([])

export const setAfterApproval = (next: string[] | null | undefined): void => {
  afterApproval.value = next ?? []
}

export const useAfterApproval = (): string[] => useSignal(afterApproval)
