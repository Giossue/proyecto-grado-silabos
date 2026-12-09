"use client"

import { Settings2 } from "lucide-react"
import { useState } from "react"
import type { TemplatePayload } from "@/api/template"
import { TemplateFormDataPanel } from "@/components/domain/configuration/TemplateFormData"
import { TemplateFormDesignPanel } from "@/components/domain/configuration/TemplateFormDesign"
import { useAfterMenuClose } from "@/components/domain/configuration/useAfterMenuClose"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { DocumentLayoutOptions } from "@/lib/documentLayout"

type TemplateFormDocumentSettingsProps = {
  draft: TemplateDraft
  presets?: TemplatePayload["presets"]
  options?: DocumentLayoutOptions | null
  logos?: TemplatePayload["logos"]
  onLogoChange?: (logo: string) => void
  onGoTo?: (fieldId: string) => void
}

/** One «Ajustes» window for the whole template: «Datos» (system data and predefined contents) and «Diseño» (logo, page, letter, colours). */
export function TemplateFormDocumentSettings({ draft, presets, options, logos, onLogoChange, onGoTo }: TemplateFormDocumentSettingsProps) {
  const [open, setOpen] = useState(false)
  const afterClose = useAfterMenuClose()

  return (
    <>
      <Button type="button" variant="ghost" size="sm" disabled={!draft.editing} data-form-settings-button data-tour="template-settings" onClick={() => setOpen(true)}>
        <Settings2 data-icon="inline-start" aria-hidden="true" />
        Ajustes
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-(--overlay-max-height) overflow-y-auto sm:max-w-3xl" onCloseAutoFocus={afterClose.onCloseAutoFocus} data-form-settings>
          <DialogHeader>
            <DialogTitle>Ajustes de la plantilla</DialogTitle>
            <DialogDescription>Los cambios se aplican al guardar la plantilla</DialogDescription>
          </DialogHeader>
          <Tabs defaultValue="datos">
            <TabsList>
              <TabsTrigger value="datos">Datos</TabsTrigger>
              <TabsTrigger value="diseno">Diseño</TabsTrigger>
            </TabsList>
            <TabsContent value="datos" className="pt-4">
              <TemplateFormDataPanel draft={draft} presets={presets} open={open} onGoTo={onGoTo} afterClose={afterClose.afterClose} onClose={() => setOpen(false)} />
            </TabsContent>
            <TabsContent value="diseno" className="pt-4">
              <TemplateFormDesignPanel draft={draft} options={options} logos={logos} onLogoChange={onLogoChange} />
            </TabsContent>
          </Tabs>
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
