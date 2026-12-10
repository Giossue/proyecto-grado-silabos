"use client"

import { useId, type ReactNode } from "react"
import type { TemplateField, TemplatePayload } from "@/api/template"
import { useAiReadPermission } from "@/components/domain/configuration/TemplateAiReadSwitch"
import { TemplateConditionBadge } from "@/components/domain/configuration/TemplateConditionBadge"
import { formPresets } from "@/components/domain/configuration/TemplateFormData"
import { TemplatePresetTool } from "@/components/domain/configuration/TemplateSelectionTools"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenuCheckboxItem } from "@/components/ui/dropdown-menu"

type FormatSetting = { checked: boolean; onChange: (format: boolean) => void }

type TemplateFormSettingsProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  draft: TemplateDraft
  sectionId: string
  field: TemplateField
  name: string
  format?: FormatSetting | null
  presets?: TemplatePayload["presets"]
}

const CONDITION_HINT = "Muestra este campo solo cuando otra respuesta cumple una condición"
const PRESET_HINT = "Reemplaza el texto por uno guardado en «Datos»"

type SettingProps = { name: string; title: string; hint: string; children: ReactNode }

function Setting({ name, title, hint, children }: SettingProps) {
  const id = useId()

  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col items-start gap-2" data-setting={name}>
      <div className="flex flex-col gap-1">
        <h3 id={id} className="text-sm font-medium" data-setting-title>{title}</h3>
        <p className="text-sm text-muted-foreground" data-setting-hint>{hint}</p>
      </div>
      {children}
    </section>
  )
}

export function TemplateFormSettings({ open, onOpenChange, draft, sectionId, field, name, presets }: TemplateFormSettingsProps) {
  const disabled = !draft.editable
  const shownPresets = formPresets(draft, presets)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-(--overlay-max-height) overflow-y-auto sm:max-w-lg" data-card-settings={field.id}>
        <DialogHeader>
          <DialogTitle>{name ? `Ajustes de «${name}»` : "Ajustes de esta tarjeta"}</DialogTitle>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-6">
          <Setting name="condicion" title="Mostrar solo si…" hint={CONDITION_HINT}>
            <TemplateConditionBadge fieldId={field.id} sectionId={sectionId} draft={draft} emptyText="Elegir condición" />
          </Setting>
          {shownPresets?.length ? (
            <Setting name="predefinido" title="Contenido predefinido" hint={PRESET_HINT}>
              <TemplatePresetTool presets={shownPresets} allowed disabled={disabled} onPreset={(preset) => draft.applyPreset(field.id, preset)} />
            </Setting>
          ) : null}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">Cerrar</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** «La IA puede leerlo» as a checkbox in the card's settings menu; it saves at once through its own API. */
export function AiReadMenuItem({ draft, field }: { draft: TemplateDraft; field: TemplateField }) {
  const { reason, checked, waiting, toggle } = useAiReadPermission({ templateId: draft.templateId, field, saved: draft.savedField(field.id) })
  return (
    <DropdownMenuCheckboxItem checked={checked} disabled={reason !== null || waiting} title={reason ?? undefined} data-card-ai onCheckedChange={toggle} onSelect={(event) => event.preventDefault()}>
      La IA puede leerlo
    </DropdownMenuCheckboxItem>
  )
}
