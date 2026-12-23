"use client"

import { ListChecks, X } from "lucide-react"
import { Button } from "@/components/ui/button"

type SelectionToggleProps = { active: boolean; disabled?: boolean; onChange: (active: boolean) => void }

export function SelectionToggle({ active, disabled = false, onChange }: SelectionToggleProps) {
  const Icon = active ? X : ListChecks

  return (
    <Button type="button" variant="outline" className="w-full sm:w-fit" disabled={disabled} onClick={() => onChange(!active)}>
      <Icon data-icon="inline-start" aria-hidden="true" />
      {active ? "Cancelar" : "Seleccionar"}
    </Button>
  )
}
