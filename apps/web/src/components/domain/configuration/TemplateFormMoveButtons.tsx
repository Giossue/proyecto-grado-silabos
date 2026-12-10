"use client"

import { ArrowDown, ArrowUp, FolderInput, type LucideIcon } from "lucide-react"
import type { ComponentProps } from "react"
import type { TemplateSectionPayload } from "@/api/template"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

type TemplateFormMoveButtonsProps = {
  name: string
  disabled: boolean
  inverted: boolean
  first: boolean
  last: boolean
  onMove: (direction: -1 | 1) => void
  sections?: TemplateSectionPayload[]
  onMoveTo?: (section: TemplateSectionPayload) => void
}

function MoveButton({ icon: Icon, inverted, className, ...props }: Omit<ComponentProps<typeof Button>, "children"> & { icon: LucideIcon; inverted: boolean }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      {...props}
      className={cn("size-6 shrink-0 text-muted-foreground", inverted && "text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground aria-expanded:bg-primary-foreground/15 aria-expanded:text-primary-foreground", className)}
    >
      <Icon aria-hidden="true" />
    </Button>
  )
}

export function TemplateFormMoveButtons({ name, disabled, inverted, first, last, onMove, sections = [], onMoveTo }: TemplateFormMoveButtonsProps) {
  return (
    <span className="inline-flex items-center" data-move-buttons>
      <IconTooltip label="Subir">
        <MoveButton icon={ArrowUp} inverted={inverted} disabled={disabled || first} aria-label={`Subir ${name}`} data-move-up onClick={() => onMove(-1)} />
      </IconTooltip>
      <IconTooltip label="Bajar">
        <MoveButton icon={ArrowDown} inverted={inverted} disabled={disabled || last} aria-label={`Bajar ${name}`} data-move-down onClick={() => onMove(1)} />
      </IconTooltip>
      {onMoveTo && sections.length > 0 ? (
        <DropdownMenu>
          <IconTooltip label="Mover a otra sección">
            <DropdownMenuTrigger asChild>
              <MoveButton icon={FolderInput} inverted={inverted} disabled={disabled} aria-label={`Mover ${name} a otra sección`} data-move-section />
            </DropdownMenuTrigger>
          </IconTooltip>
          <DropdownMenuContent align="start" className="max-w-80">
            <DropdownMenuGroup>
              {sections.map((section) => (
                <DropdownMenuItem key={section.id} onSelect={() => onMoveTo(section)}>
                  <span className="truncate">{section.title.trim() || "Sección sin título"}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </span>
  )
}
