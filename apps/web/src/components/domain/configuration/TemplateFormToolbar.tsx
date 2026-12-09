"use client"

import { CirclePlus, Rows2, Type } from "lucide-react"
import type { KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type TemplateFormToolbarProps = {
  disabled?: boolean
  className?: string
  onAddQuestion: () => void
  onAddText: () => void
  onAddSection: () => void
}

const ACTIONS = [
  { label: "Agregar pregunta", icon: CirclePlus, action: "onAddQuestion" },
  { label: "Agregar texto fijo", icon: Type, action: "onAddText" },
  { label: "Agregar sección", icon: Rows2, action: "onAddSection" },
] as const

export function TemplateFormToolbar({ disabled = false, className, ...actions }: TemplateFormToolbarProps) {
  const roam = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0
    if (!step) return
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")]
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (index < 0) return
    event.preventDefault()
    buttons[(index + step + buttons.length) % buttons.length]?.focus()
  }

  return (
    <div
      role="toolbar"
      aria-label="Agregar a la plantilla"
      aria-orientation="vertical"
      data-form-toolbar
      data-tour="template-add"
      className={cn("flex w-fit flex-wrap gap-1 rounded-lg border bg-card p-1 shadow-sm lg:flex-col", className)}
      onKeyDown={roam}
    >
      {ACTIONS.map(({ label, icon: Icon, action }) => (
        <Button key={label} type="button" variant="ghost" size="sm" className="justify-start" disabled={disabled} onClick={actions[action]}>
          <Icon data-icon="inline-start" aria-hidden="true" />
          {label}
        </Button>
      ))}
    </div>
  )
}
