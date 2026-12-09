"use client"

import { FileStack } from "lucide-react"
import type { TemplatePreset } from "@/api/template"
import { MenuTooltip } from "@/components/domain/MenuTooltip"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

type TemplatePresetToolProps = {
  presets?: TemplatePreset[]
  allowed: boolean
  disabled?: boolean
  onPreset: (preset: TemplatePreset) => void
}

export function TemplatePresetTool({ presets, allowed, disabled = false, onPreset }: TemplatePresetToolProps) {
  if (!presets?.length) return null
  const tooltip = allowed ? "Reemplaza el contenido del campo por uno ya armado" : "Contenido predefinido: elija un campo"

  return (
    <MenuTooltip label={tooltip}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" aria-label="Contenido predefinido" disabled={disabled || !allowed} data-preset-tool onMouseDown={(event) => event.preventDefault()}>
            <FileStack data-icon="inline-start" aria-hidden="true" />
            Contenido predefinido
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Contenido predefinido</DropdownMenuLabel>
            {presets.map((preset) => (
              <DropdownMenuItem key={preset.key} onSelect={() => onPreset(preset)}>{preset.label}</DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </MenuTooltip>
  )
}
