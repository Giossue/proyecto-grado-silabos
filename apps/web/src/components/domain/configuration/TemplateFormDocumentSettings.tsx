"use client"

import { Settings2 } from "lucide-react"
import { useState } from "react"
import type { TemplatePayload } from "@/api/template"
import { TemplateFormDesignPanel } from "@/components/domain/configuration/TemplateFormDesign"
import { useAfterMenuClose } from "@/components/domain/configuration/useAfterMenuClose"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type TemplateFormDocumentSettingsProps = {
  draft: TemplateDraft
  logos?: TemplatePayload["logos"]
  onLogoChange?: (logo: string) => void
}

/** The «Ajustes» window of the template: the logo and the text a blank answer shows. */
export function TemplateFormDocumentSettings({ draft, logos, onLogoChange }: TemplateFormDocumentSettingsProps) {
  const [open, setOpen] = useState(false)
  const afterClose = useAfterMenuClose()

  return (
    <>
      <Button type="button" variant="ghost" size="sm" disabled={!draft.editing} data-form-settings-button data-tour="template-settings" onClick={() => setOpen(true)}>
        <Settings2 data-icon="inline-start" aria-hidden="true" />
        Ajustes
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-(--overlay-max-height) overflow-y-auto sm:max-w-lg" onCloseAutoFocus={afterClose.onCloseAutoFocus} data-form-settings>
          <DialogHeader>
            <DialogTitle>Ajustes de la plantilla</DialogTitle>
            <DialogDescription>Los cambios se aplican al guardar la plantilla</DialogDescription>
          </DialogHeader>
          <TemplateFormDesignPanel draft={draft} logos={logos} onLogoChange={onLogoChange} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button">Listo</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
