"use client"

import { useId, type ReactNode } from "react"
import { FORM_LABEL } from "@/components/domain/configuration/templateFormLabel"
import { FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { isSignatureVariable } from "@/lib/signatureVariables"
import { isSheetMark } from "@silabos/shared/lib/sheetMarks"
import { shownInCard } from "@silabos/shared/lib/teacherFormation"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import type { SystemRule } from "@silabos/shared/schemas/templateForm"

type TemplateFormRuleProps = {
  value?: SystemRule
  variables?: TemplateVariable[]
  disabled?: boolean
  onValueChange: (value: SystemRule | undefined) => void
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
const NEW_RULE: SystemRule = { dato: "", regla: "diferente", valor: "0" }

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
  const id = useId()
  const write = (change: Partial<SystemRule>): void => value && onValueChange({ ...value, ...change })

  return (
    <div className="flex min-w-0 flex-col gap-4" data-card-rule>
      <div className="flex flex-col gap-1">
        <FieldLabel htmlFor={`${id}-who`} className={FORM_LABEL}>¿Quién responde?</FieldLabel>
        <NativeSelect id={`${id}-who`} value={value ? "sistema" : "docente"} disabled={disabled} data-rule-who onChange={(event) => onValueChange(event.target.value === "sistema" ? NEW_RULE : undefined)}>
          <NativeSelectOption value="docente">El docente</NativeSelectOption>
          <NativeSelectOption value="sistema">El sistema</NativeSelectOption>
        </NativeSelect>
      </div>
      {value ? (
        <>
          <div className="flex flex-col gap-1">
            <FieldTitle className={FORM_LABEL}>Condición</FieldTitle>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="text-sm">Si</span>
              <NativeSelect value={value.dato} disabled={disabled} aria-label="Dato del sistema" aria-invalid={value.dato === "" || undefined} data-rule-data onChange={(event) => write({ dato: event.target.value })}>
                <NativeSelectOption value="" disabled>Elija un dato</NativeSelectOption>
                {ruleData(variables).map(({ key, label }) => <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
              </NativeSelect>
              <NativeSelect value={value.regla} disabled={disabled} aria-label="Comparación" data-rule-kind onChange={(event) => write({ regla: event.target.value as SystemRule["regla"] })}>
                {RULES.map(([regla, label]) => <NativeSelectOption key={regla} value={regla}>{label}</NativeSelectOption>)}
              </NativeSelect>
              {value.regla === "existe" ? null : (
                <Input value={value.valor ?? ""} disabled={disabled} aria-label="Valor" aria-invalid={!value.valor?.trim() || undefined} autoComplete="off" className="w-32" data-rule-value onChange={(event) => write({ valor: event.target.value })} />
              )}
            </div>
          </div>
          <Branch name="si" title="Si se cumple">{met}</Branch>
          <Branch name="no" title="Si no se cumple">{unmet}</Branch>
        </>
      ) : null}
    </div>
  )
}
