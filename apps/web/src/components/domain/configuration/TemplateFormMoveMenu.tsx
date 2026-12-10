"use client"

import { ArrowDown, ArrowUp, GripVertical } from "lucide-react"
import type { ReactNode } from "react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

type TemplateFormMoveMenuProps = {
  label: string
  disabled: boolean
  inverted: boolean
  first: boolean
  last: boolean
  onMove: (direction: -1 | 1) => void
  children?: ReactNode
}

export function TemplateFormMoveMenu({ label, disabled, inverted, first, last, onMove, children }: TemplateFormMoveMenuProps) {
  return (
    <DropdownMenu>
      <IconTooltip label="Mover">
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            data-move-menu
            disabled={disabled}
            aria-label={label}
            className={cn("size-6 shrink-0 text-muted-foreground", inverted && "text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground aria-expanded:bg-primary-foreground/15 aria-expanded:text-primary-foreground")}
          >
            <GripVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
      </IconTooltip>
      <DropdownMenuContent align="start">
        <DropdownMenuGroup>
          <DropdownMenuItem disabled={first} onSelect={() => onMove(-1)}>
            <ArrowUp aria-hidden="true" />
            Subir
          </DropdownMenuItem>
          <DropdownMenuItem disabled={last} onSelect={() => onMove(1)}>
            <ArrowDown aria-hidden="true" />
            Bajar
          </DropdownMenuItem>
          {children}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
