"use client"

import { GripVertical } from "lucide-react"
import type { DragEvent } from "react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type TemplateFormDragHandleProps = {
  label: string
  disabled: boolean
  onDragStart: (event: DragEvent) => void
  onDragEnd: () => void
  className?: string
}

export function TemplateFormDragHandle({ label, disabled, onDragStart, onDragEnd, className }: TemplateFormDragHandleProps) {
  return (
    <IconTooltip label={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        data-drag-handle
        draggable={!disabled}
        disabled={disabled}
        aria-label={label}
        className={cn("shrink-0 cursor-grab text-muted-foreground active:cursor-grabbing", className)}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <GripVertical aria-hidden="true" />
      </Button>
    </IconTooltip>
  )
}
