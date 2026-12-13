"use client"

import { CircleCheck, TriangleAlert } from "lucide-react"
import { cn } from "@/lib/utils"
import type { TableCheck } from "@silabos/shared/lib/responseTable"
import { formatTotal } from "@silabos/shared/lib/blocks/scope"

export const BELOW_HOURS = "[&_:is(input,textarea,button)]:scroll-mt-24 max-sm:[&_:is(input,textarea,button)]:scroll-mt-48"

export const budgetShown = ({ shown, used, target }: TableCheck): boolean => shown && (used !== 0 || (target !== null && target !== 0))

const amount = (value: number): string => formatTotal(value).replace(".", ",")

const remaining = (left: number, verb: "falta" | "sobra"): string => {
  const shown = amount(Math.abs(left))
  return `${shown === "1" ? verb : `${verb}n`} ${shown}`
}

const lineText = ({ label, op, used, target }: TableCheck): string => {
  if (target === null) return `${label} ${amount(used)}`
  const left = target - used
  if (op === "igual") return `${label} ${amount(used)} de ${amount(target)} · ${Math.abs(left) <= 0.001 ? "completo" : remaining(left, left < 0 ? "sobra" : "falta")}`
  if (op === "al_menos") return `${label} ${amount(used)} · mínimo ${amount(target)} · ${left <= 0.001 ? "cumple" : remaining(left, "falta")}`
  return `${label} ${amount(used)} · máximo ${amount(target)} · ${left >= -0.001 ? "cumple" : remaining(left, "sobra")}`
}

function BudgetLine({ check }: { check: TableCheck }) {
  const done = check.met === true
  const over = check.met === false && check.op !== "al_menos" && check.target !== null && check.used > check.target
  return (
    <li className={cn("flex items-center gap-1.5", over && "font-medium text-destructive-text", done && "font-medium")} style={done ? { color: "var(--hours-complete)" } : undefined}>
      {done ? <CircleCheck className="size-4" aria-hidden="true" /> : null}
      {over ? <TriangleAlert className="size-4" aria-hidden="true" /> : null}
      {lineText(check)}
    </li>
  )
}

export function HoursBudget({ checks }: { checks: TableCheck[] }) {
  if (checks.length === 0) return null
  return (
    <div data-hours-budget="" className="sticky top-(--hours-top,0px) z-10 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-md bg-card px-4 py-3 text-sm shadow-surface ring-1 ring-surface-ring max-sm:top-(--app-banner-height,0px)">
      <ul className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums" aria-live="polite">
        {checks.map((check, index) => (
          <BudgetLine key={index} check={check} />
        ))}
      </ul>
    </div>
  )
}
