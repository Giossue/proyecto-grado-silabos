"use client"

import { ChoiceGroup, ClearChoice } from "@/components/domain/ChoiceGroup"
import { responseRequired, responseScale, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"

type LinearScaleProps = {
  attrs: ResponseAttrs
  label: string
  disabled?: boolean
  onValueChange: (value: number | null) => void
}

/** A linear scale like Google Forms: the numbers in a row, with the labels of both ends beside them. */
export function LinearScale({ attrs, label, disabled = false, onValueChange }: LinearScaleProps) {
  const { min, max, minLabel, maxLabel } = responseScale(attrs)
  const numbers = Array.from({ length: max - min + 1 }, (_, index) => String(min + index))
  const chosen = typeof attrs.value === "number" ? String(attrs.value) : undefined

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" data-response-scale>
      {minLabel ? <span className="text-sm text-muted-foreground">{minLabel}</span> : null}
      <ChoiceGroup
        value={chosen}
        label={label}
        disabled={disabled}
        options={numbers.map((number) => ({ value: number, label: number }))}
        onValueChange={(next) => onValueChange(next === "" ? null : Number(next))}
      />
      {maxLabel ? <span className="text-sm text-muted-foreground">{maxLabel}</span> : null}
      {!responseRequired(attrs) && chosen !== undefined ? <ClearChoice label={label} disabled={disabled} onClear={() => onValueChange(null)} /> : null}
    </div>
  )
}
