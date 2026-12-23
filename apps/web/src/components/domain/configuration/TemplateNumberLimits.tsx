"use client"

import { useId, useState } from "react"
import { GuardedNumberInput } from "@/components/domain/GuardedNumberInput"
import { Field, FieldLabel } from "@/components/ui/field"
import { parseNumber } from "@silabos/shared/lib/blocks/scope"
import { numberText } from "@silabos/shared/lib/blocks/types"
import { decimalComma, responseNumberSchema, type ResponseSettings } from "@silabos/shared/lib/responseKinds"

type NumberLimits = Pick<ResponseSettings, "minValue" | "maxValue">

type TemplateNumberLimitsProps = NumberLimits & {
  decimals: boolean
  disabled?: boolean
  onChange: (limits: NumberLimits) => void
}

type LimitInputProps = { id: string; value: number | undefined; decimals: boolean; disabled: boolean; invalid: boolean; onChange: (value: number | undefined) => void }

const limitOf = (text: string): number | undefined => (text === "" ? undefined : (parseNumber(text) ?? undefined))

function LimitInput({ id, value, decimals, disabled, invalid, onChange }: LimitInputProps) {
  const written = value === undefined ? "" : decimalComma(value)
  const [typed, setTyped] = useState(written)
  const schema = responseNumberSchema({ decimals })

  return (
    <GuardedNumberInput
      id={id}
      schema={schema}
      inputMode={decimals ? "decimal" : "numeric"}
      autoComplete="off"
      placeholder="Sin límite"
      value={limitOf(typed) === value ? typed : written}
      disabled={disabled}
      aria-invalid={invalid || undefined}
      onChange={(event) => {
        const next = numberText(event.target.value, schema).replace(".", ",")
        setTyped(next)
        onChange(limitOf(next))
      }}
    />
  )
}

export function TemplateNumberLimits({ minValue, maxValue, decimals, disabled = false, onChange }: TemplateNumberLimitsProps) {
  const id = useId()
  const wrong = minValue !== undefined && maxValue !== undefined && minValue > maxValue

  return (
    <div className="flex flex-col gap-2" data-card-number-limits>
      <div className="flex flex-wrap gap-4">
        <Field className="w-32">
          <FieldLabel htmlFor={`${id}-min`}>Mínimo</FieldLabel>
          <LimitInput id={`${id}-min`} value={minValue} decimals={decimals} disabled={disabled} invalid={wrong} onChange={(value) => onChange({ minValue: value })} />
        </Field>
        <Field className="w-32">
          <FieldLabel htmlFor={`${id}-max`}>Máximo</FieldLabel>
          <LimitInput id={`${id}-max`} value={maxValue} decimals={decimals} disabled={disabled} invalid={wrong} onChange={(value) => onChange({ maxValue: value })} />
        </Field>
      </div>
      {wrong ? <p className="text-sm text-destructive-text" role="status">El mínimo no puede superar el máximo</p> : null}
    </div>
  )
}
