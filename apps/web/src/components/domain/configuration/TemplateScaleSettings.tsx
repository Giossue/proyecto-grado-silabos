"use client"

import { useId, useState } from "react"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { collapsedSetting, RESPONSE_SCALE_ENDS, RESPONSE_SCALE_LABEL_LENGTH, RESPONSE_SCALE_STARTS } from "@silabos/shared/lib/responseKinds"

export type ScaleSettingName = "scaleMin" | "scaleMax" | "minLabel" | "maxLabel"
export type ScaleSettingValues = Record<ScaleSettingName, string>

type TemplateScaleSettingsProps = {
  values: ScaleSettingValues
  disabled?: boolean
  onValueChange: (name: ScaleSettingName, value: string) => void
}

const SCALE_ENDS = Array.from({ length: RESPONSE_SCALE_ENDS.to - RESPONSE_SCALE_ENDS.from + 1 }, (_, index) => RESPONSE_SCALE_ENDS.from + index)

function useTypedLabel(saved: string): [string, (typed: string) => void] {
  const [typed, setTyped] = useState(saved)
  return [collapsedSetting(typed) === collapsedSetting(saved) ? typed : saved, setTyped]
}

export function TemplateScaleSettings({ values, disabled = false, onValueChange }: TemplateScaleSettingsProps) {
  const id = useId()
  const [minLabel, setMinLabel] = useTypedLabel(values.minLabel)
  const [maxLabel, setMaxLabel] = useTypedLabel(values.maxLabel)

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <FieldLabel htmlFor={`${id}-scale-min`}>Desde</FieldLabel>
          <NativeSelect id={`${id}-scale-min`} value={values.scaleMin} disabled={disabled} data-response-scale-min onChange={(event) => onValueChange("scaleMin", event.target.value)}>
            {RESPONSE_SCALE_STARTS.map((number) => (
              <NativeSelectOption key={number} value={String(number)}>
                {number}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-scale-max`}>Hasta</FieldLabel>
          <NativeSelect id={`${id}-scale-max`} value={values.scaleMax} disabled={disabled} data-response-scale-max onChange={(event) => onValueChange("scaleMax", event.target.value)}>
            {SCALE_ENDS.map((number) => (
              <NativeSelectOption key={number} value={String(number)}>
                {number}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor={`${id}-min-label`}>{`Etiqueta del ${values.scaleMin}`}</FieldLabel>
        <Input
          id={`${id}-min-label`}
          value={minLabel}
          maxLength={RESPONSE_SCALE_LABEL_LENGTH}
          autoComplete="off"
          placeholder="Opcional"
          disabled={disabled}
          data-response-min-label
          onChange={(event) => {
            setMinLabel(event.target.value)
            onValueChange("minLabel", event.target.value)
          }}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-max-label`}>{`Etiqueta del ${values.scaleMax}`}</FieldLabel>
        <Input
          id={`${id}-max-label`}
          value={maxLabel}
          maxLength={RESPONSE_SCALE_LABEL_LENGTH}
          autoComplete="off"
          placeholder="Opcional"
          disabled={disabled}
          data-response-max-label
          onChange={(event) => {
            setMaxLabel(event.target.value)
            onValueChange("maxLabel", event.target.value)
          }}
        />
        <FieldDescription>Se muestran junto a los extremos de la escala</FieldDescription>
      </Field>
    </>
  )
}
