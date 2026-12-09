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
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { fieldFiller, type FieldFiller } from "@/types/configuration"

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

const FILLER_HINT = "Apagado, el texto sale igual en todos los sílabos"
const AI_HINT = "El asistente del docente puede leer este campo"
const CONDITION_HINT = "Muestra este campo solo cuando otra respuesta cumple una condición"
const FORMAT_HINT = "Permite negrita, cursiva y listas"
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

function TeacherEditsField({ field, disabled, onChange }: { field: TemplateField; disabled: boolean; onChange: (filler: FieldFiller) => void }) {
  const id = useId()
  return (
    <Field orientation="horizontal" className="w-fit" data-setting="quien" data-field-filler>
      <Switch id={id} checked={fieldFiller(field) === "docente"} disabled={disabled} data-teacher-edits onCheckedChange={(on) => onChange(on ? "docente" : "institucional")} />
      <FieldContent>
        <FieldLabel htmlFor={id} data-setting-title>El docente puede modificarlo</FieldLabel>
        <FieldDescription data-setting-hint>{FILLER_HINT}</FieldDescription>
      </FieldContent>
    </Field>
  )
}

function AiReadField({ draft, field }: { draft: TemplateDraft; field: TemplateField }) {
  const id = useId()
  const { reason, loadFailed, checked, waiting, retry, toggle } = useAiReadPermission({ templateId: draft.templateId, field, saved: draft.savedField(field.id) })

  return (
    <Field orientation="horizontal" data-disabled={Boolean(reason) || waiting || undefined} className="w-fit" data-setting="ia" data-card-ai>
      <Switch id={id} checked={checked} disabled={reason !== null || waiting} aria-describedby={reason ? `${id}-reason` : undefined} onCheckedChange={toggle} />
      <FieldContent>
        <FieldLabel htmlFor={id} data-setting-title>La IA puede leerlo</FieldLabel>
        <FieldDescription className="flex flex-wrap items-center gap-x-2" data-setting-hint>
          {reason ? <span id={`${id}-reason`}>{reason}</span> : AI_HINT}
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

function FormatField({ format, disabled }: { format: FormatSetting; disabled: boolean }) {
  const id = useId()

  return (
    <Field orientation="horizontal" className="w-fit" data-setting="formato">
      <Switch id={id} checked={format.checked} disabled={disabled} data-card-format onCheckedChange={format.onChange} />
      <FieldContent>
        <FieldLabel htmlFor={id} data-setting-title>Con formato</FieldLabel>
        <FieldDescription data-setting-hint>{FORMAT_HINT}</FieldDescription>
      </FieldContent>
    </Field>
  )
}

export function TemplateFormSettings({ open, onOpenChange, draft, sectionId, field, name, format, presets }: TemplateFormSettingsProps) {
  const disabled = !draft.editable
  const shownPresets = formPresets(draft, presets)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-(--overlay-max-height) overflow-y-auto sm:max-w-lg" data-card-settings={field.id}>
        <DialogHeader>
          <DialogTitle>{name ? `Ajustes de «${name}»` : "Ajustes de esta tarjeta"}</DialogTitle>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-6">
          <TeacherEditsField field={field} disabled={disabled} onChange={(filler) => draft.setFieldFiller(field.id, filler)} />
          <AiReadField draft={draft} field={field} />
          <Setting name="condicion" title="Mostrar solo si…" hint={CONDITION_HINT}>
            <TemplateConditionBadge fieldId={field.id} sectionId={sectionId} draft={draft} emptyText="Elegir condición" />
          </Setting>
          {format ? <FormatField format={format} disabled={disabled} /> : null}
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
