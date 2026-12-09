"use client"

import { useId } from "react"
import type { TemplateField, TemplatePayload } from "@/api/template"
import { useAiReadPermission } from "@/components/domain/configuration/TemplateAiReadSwitch"
import { TemplateFillerToggle } from "@/components/domain/configuration/TemplateFieldControls"
import { formPresets } from "@/components/domain/configuration/TemplateFormData"
import { TemplatePresetTool } from "@/components/domain/configuration/TemplateSelectionTools"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"

type TemplateFormSettingsProps = {
  draft: TemplateDraft
  field: TemplateField
  presets?: TemplatePayload["presets"]
}

function AiReadField({ draft, field }: Omit<TemplateFormSettingsProps, "presets">) {
  const id = useId()
  const { reason, loadFailed, checked, waiting, retry, toggle } = useAiReadPermission({ templateId: draft.templateId, field, saved: draft.savedField(field.id) })

  return (
    <Field orientation="horizontal" data-disabled={Boolean(reason) || waiting || undefined} className="w-fit" data-card-ai>
      <Switch id={id} checked={checked} disabled={reason !== null || waiting} aria-describedby={reason ? `${id}-reason` : undefined} onCheckedChange={toggle} />
      <FieldContent>
        <FieldLabel htmlFor={id}>La IA puede leerlo</FieldLabel>
        <FieldDescription className="flex flex-wrap items-center gap-x-2">
          {reason ? <span id={`${id}-reason`}>{reason}</span> : "Asistente del docente"}
          {loadFailed ? (
            <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={retry}>
              Reintentar
            </Button>
          ) : null}
        </FieldDescription>
      </FieldContent>
      {waiting ? <Spinner /> : null}
    </Field>
  )
}

export function TemplateFormSettings({ draft, field, presets }: TemplateFormSettingsProps) {
  const disabled = !draft.editable

  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4 border-t pt-4" data-card-settings>
      <FieldSet className="w-fit gap-2">
        <FieldLegend variant="label" className="mb-0">¿Quién lo llena?</FieldLegend>
        <TemplateFillerToggle field={field} disabled={disabled} onFiller={(filler) => draft.setFieldFiller(field.id, filler)} />
      </FieldSet>
      <AiReadField draft={draft} field={field} />
      <TemplatePresetTool presets={formPresets(draft, presets)} allowed disabled={disabled} onPreset={(preset) => draft.applyPreset(field.id, preset)} />
    </div>
  )
}
