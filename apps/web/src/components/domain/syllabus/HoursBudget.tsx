"use client"

import { CircleCheck, TriangleAlert } from "lucide-react"
import { cn } from "@/lib/utils"
import type { SumBudget } from "@silabos/shared/lib/blocks/rules"
import { formatTotal } from "@silabos/shared/lib/blocks/scope"

export const BELOW_HOURS = "[&_:is(input,textarea,button)]:scroll-mt-24 max-sm:[&_:is(input,textarea,button)]:scroll-mt-48"

export const budgetShown = ({ used, limit }: SumBudget): boolean => used !== 0 || (limit !== null && limit !== 0)

const hours = (amount: number): string => formatTotal(amount).replace(".", ",")

function BudgetLine({ budget: { label, used, limit } }: { budget: SumBudget }) {
  if (limit === null) return <li>{`${label} ${hours(used)} ${hours(used) === "1" ? "usada" : "usadas"}`}</li>
  const left = limit - used
  const done = Math.abs(left) <= 0.001
  const over = !done && left < 0
  const amount = hours(Math.abs(left))
  const verb = over ? "sobra" : "falta"
  const state = done ? "completo" : `${amount === "1" ? verb : `${verb}n`} ${amount}`
  return (
    <li className={cn("flex items-center gap-1.5", over && "font-medium text-destructive-text", done && "font-medium")} style={done ? { color: "var(--hours-complete)" } : undefined}>
      {done ? <CircleCheck className="size-4" aria-hidden="true" /> : null}
      {over ? <TriangleAlert className="size-4" aria-hidden="true" /> : null}
      {`${label} ${hours(used)} de ${hours(limit)} · ${state}`}
    </li>
  )
}

export function HoursBudget({ budgets, title }: { budgets: SumBudget[]; title: string }) {
  if (budgets.length === 0) return null
  return (
    <div data-hours-budget="" className="sticky top-(--hours-top,0px) z-10 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-md bg-card px-4 py-3 text-sm shadow-surface ring-1 ring-surface-ring max-sm:top-(--app-banner-height,0px)">
      {title ? <span className="font-semibold">{title}</span> : null}
      <ul className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums" aria-live="polite">
        {budgets.map((budget) => (
          <BudgetLine key={budget.path} budget={budget} />
        ))}
      </ul>
    </div>
  )
}
