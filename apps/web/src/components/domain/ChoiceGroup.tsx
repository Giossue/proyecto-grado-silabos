"use client"

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

type ChoiceGroupProps = {
  value?: string
  options: Array<{ value: string; label: string }>
  label: string
  disabled?: boolean
  className?: string
  /** Choosing the marked option again unmarks it (the value becomes empty). */
  clearable?: boolean
  onValueChange: (value: string) => void
}

const TOGGLE_CHOICE =
  "border border-input bg-control px-2.5 disabled:pointer-events-auto disabled:cursor-not-allowed data-[state=on]:border-toggle-active-border"

export function ChoiceGroup({ value, options, label, disabled, className, clearable = false, onValueChange }: ChoiceGroupProps) {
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

  return (
    <RadioGroup
      value={value ?? ""}
      aria-label={label}
      disabled={disabled}
      orientation="horizontal"
      className={cn("flex flex-wrap gap-2", className)}
      onValueChange={onValueChange}
    >
      {options.map((option) => (
        <RadioGroupItem key={option.value} value={option.value} variant="choice">
          {option.label}
        </RadioGroupItem>
      ))}
    </RadioGroup>
  )
}
