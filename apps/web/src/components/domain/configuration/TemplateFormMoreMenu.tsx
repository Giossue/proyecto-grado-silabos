"use client"

import { Braces, Ellipsis, Moon, Sun } from "lucide-react"
import { useState } from "react"
import { TemplateJsonDialog } from "@/components/domain/configuration/TemplateJsonDialog"
import { useAfterMenuClose } from "@/components/domain/configuration/useAfterMenuClose"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useAppearance } from "@/composables/useAppearance"
import { toast } from "@/lib/toast"

type TemplateFormMoreMenuProps = {
  draft: TemplateDraft
  locked: boolean
  onChanged?: () => void
  onLeave?: () => void
}

export function TemplateFormMoreMenu({ draft, locked, onChanged, onLeave }: TemplateFormMoreMenuProps) {
  const [jsonOpen, setJsonOpen] = useState(false)
  const menu = useAfterMenuClose()
  const { appearance, updateAppearance } = useAppearance()
  const dark = appearance === "dark"

  const imported = (): void => {
    toast.success("Plantilla actualizada desde el JSON")
    draft.cancel()
    onChanged?.()
    onLeave?.()
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" disabled={draft.busy} data-tour="template-more">
            <Ellipsis data-icon="inline-start" aria-hidden="true" />
            Más
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={menu.onCloseAutoFocus}>
          <DropdownMenuGroup>
            <DropdownMenuItem disabled={locked} onSelect={menu.afterClose(() => setJsonOpen(true))}>
              <Braces aria-hidden="true" />
              Plantilla como JSON
            </DropdownMenuItem>
            <DropdownMenuItem data-theme-toggle onSelect={() => updateAppearance(dark ? "light" : "dark")}>
              {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
              {dark ? "Tema claro" : "Tema oscuro"}
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <TemplateJsonDialog open={jsonOpen} onOpenChange={setJsonOpen} templateId={draft.templateId} locked={locked} unsaved={draft.dirty} onImported={imported} />
    </>
  )
}
