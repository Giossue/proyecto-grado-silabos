"use client"

import type { ReactNode } from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { isSignatureVariable } from "@/lib/signatureVariables"
import { isSheetMark } from "@silabos/shared/lib/sheetMarks"
import { shownInCard } from "@silabos/shared/lib/teacherFormation"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import type { SystemRule } from "@silabos/shared/schemas/templateForm"

type TemplateFormRuleProps = {
  value: SystemRule
  variables?: TemplateVariable[]
  disabled?: boolean
  onValueChange: (value: SystemRule) => void
  met: ReactNode
  unmet: ReactNode
}

const RULES: Array<[SystemRule["regla"], string]> = [
  ["existe", "existe"],
  ["diferente", "es diferente de"],
  ["igual", "es igual a"],
  ["mayor", "es mayor que"],
  ["menor", "es menor que"],
]
export const NEW_RULE: SystemRule = { dato: "", regla: "diferente", valor: "0" }

const ruleData = (variables: TemplateVariable[]): TemplateVariable[] =>
  variables
    .filter((variable) => !shownInCard(variable) && !isSignatureVariable(variable.key) && !isSheetMark("sistema", variable.key))
    .sort((left, right) => left.label.localeCompare(right.label, "es"))

function Branch({ name, title, children }: { name: string; title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1" data-rule-branch={name}>
      <p className="text-sm font-medium">{title}</p>
      {children}
    </div>
  )
}

export function TemplateFormRule({ value, variables = [], disabled = false, onValueChange, met, unmet }: TemplateFormRuleProps) {
  const write = (change: Partial<SystemRule>): void => onValueChange({ ...value, ...change })

  return (
    <div className="flex min-w-0 flex-col gap-4" data-card-rule>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="text-sm">Si</span>
        <Select value={value.dato === "" ? undefined : value.dato} disabled={disabled} onValueChange={(dato) => write({ dato })}>
          <SelectTrigger className="w-auto min-w-48" aria-label="Dato del sistema" aria-invalid={value.dato === "" || undefined} data-rule-data>
            <SelectValue placeholder="Elija un dato" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {ruleData(variables).map(({ key, label }) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Select value={value.regla} disabled={disabled} onValueChange={(regla) => write({ regla: regla as SystemRule["regla"] })}>
          <SelectTrigger className="w-auto" aria-label="Comparación" data-rule-kind>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {RULES.map(([regla, label]) => <SelectItem key={regla} value={regla}>{label}</SelectItem>)}
            </SelectGroup>
          </SelectContent>
        </Select>
        {value.regla === "existe" ? null : (
          <Input value={value.valor ?? ""} disabled={disabled} aria-label="Valor" aria-invalid={!value.valor?.trim() || undefined} autoComplete="off" className="w-32" data-rule-value onChange={(event) => write({ valor: event.target.value })} />
        )}
      </div>
      <Branch name="si" title="Si se cumple">{met}</Branch>
      <Branch name="no" title="Si no se cumple">{unmet}</Branch>
    </div>
  )
}
