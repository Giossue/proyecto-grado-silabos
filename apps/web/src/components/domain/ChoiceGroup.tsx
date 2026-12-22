"use client"

import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

type ChoiceGroupProps = {
  value?: string
  options: Array<{ value: string; label: string; disabled?: boolean }>
  label: string
  disabled?: boolean
  className?: string
  /** Choosing the marked option again unmarks it (the value becomes empty). */
  clearable?: boolean
  removable?: boolean
  onValueChange: (value: string) => void
}

const TOGGLE_CHOICE =
  "border border-input bg-control px-2.5 disabled:pointer-events-auto disabled:cursor-not-allowed data-[state=on]:border-toggle-active-border"

export function ChoiceGroup({ value, options, label, disabled, className, clearable = false, removable = false, onValueChange }: ChoiceGroupProps) {
  if (clearable) {
    return (
      <ToggleGroup type="single" value={value ?? ""} aria-label={label} disabled={disabled} className={cn("flex-wrap", className)} onValueChange={onValueChange}>
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value} className={TOGGLE_CHOICE}>
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    )
  }

  const group = (
    <RadioGroup
      value={value ?? ""}
      aria-label={label}
      disabled={disabled}
      orientation="horizontal"
      className={cn("flex flex-wrap gap-2", removable ? undefined : className)}
      onValueChange={onValueChange}
    >
      {options.map((option) => (
        <RadioGroupItem key={option.value} value={option.value} disabled={option.disabled} variant="choice">
          {option.label}
        </RadioGroupItem>
      ))}
    </RadioGroup>
  )
  if (!removable) return group

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {group}
      {value ? <ClearChoice label={label} disabled={disabled} onClear={() => onValueChange("")} /> : null}
    </div>
  )
}

export function ClearChoice({ label, disabled, onClear }: { label: string; disabled?: boolean; onClear: () => void }) {
  return (
    <Button type="button" variant="secondary" size="sm" className="w-fit" aria-label={`Quitar elección de ${label}`} disabled={disabled} data-choice-clear onClick={onClear}>
      <X data-icon="inline-start" aria-hidden="true" />
      Quitar elección
    </Button>
  )
}
