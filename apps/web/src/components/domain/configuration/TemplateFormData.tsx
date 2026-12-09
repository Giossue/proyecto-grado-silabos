"use client"

import { useQuery } from "@tanstack/react-query"
import { Database } from "lucide-react"
import { useState } from "react"
import { getTemplateJson, type TemplatePayload, type TemplatePreset } from "@/api/template"
import { TemplatePresetsEditor } from "@/components/domain/configuration/TemplatePresetsEditor"
import { TemplateVariablesEditor } from "@/components/domain/configuration/TemplateVariablesEditor"
import { useAfterMenuClose } from "@/components/domain/configuration/useAfterMenuClose"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { templateRuntime } from "@/lib/blocks/runtime"
import { scrollBehavior } from "@/lib/motion"
import { presetCatalog, presetsFromCatalog, variableCatalog, variablesFromExport, variableUses } from "@/lib/templateData"

type SavedVariables = TemplatePayload["variables"]
type SavedPresets = TemplatePayload["presets"]

const FOCUSABLE = 'input:not([disabled]), textarea:not([disabled]), [contenteditable="true"], button:not([disabled]), [tabindex]:not([tabindex="-1"])'

export const formVariables = (draft: TemplateDraft, saved: SavedVariables): SavedVariables => (draft.variables ? variableCatalog(draft.variables, saved) : saved)

export const formPresets = (draft: TemplateDraft, saved: SavedPresets): TemplatePreset[] => presetCatalog(draft.presets ?? presetsFromCatalog(saved), saved ?? [], draft.sections)

type TemplateFormDataButtonProps = {
  draft: TemplateDraft
  presets?: SavedPresets
  onGoTo?: (fieldId: string) => void
}

type TemplateFormDataPanelProps = {
  draft: TemplateDraft
  presets?: SavedPresets
  open: boolean
  onGoTo?: (fieldId: string) => void
  afterClose: (action: () => void) => () => void
  onClose: () => void
}

/** «Datos del sistema» and «Contenidos predefinidos», shown inside a dialog the caller owns. */
export function TemplateFormDataPanel({ draft, presets, open, onGoTo, afterClose, onClose }: TemplateFormDataPanelProps) {
  const exportQuery = useQuery({
    queryKey: ["template", draft.templateId, "json", draft.session],
    queryFn: () => getTemplateJson(draft.templateId),
    enabled: open && draft.editing,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
  const variableBase = exportQuery.data === undefined ? null : variablesFromExport(exportQuery.data)
  const savedPresets = presetsFromCatalog(presets)
  const fields = draft.sections.flatMap((section) => section.fields)
  const disabled = !draft.editable

  const usesOf = (key: string): string[] => variableUses(key, { sections: draft.sections, blocks: templateRuntime().definition?.blocks ?? {}, presets: formPresets(draft, presets) })
  const goTo = (key: string): void => {
    const field = fields.find((item) => item.key === key)
    if (field) {
      onGoTo?.(field.id)
      afterClose(() => {
        const card = document.querySelector<HTMLElement>(`[data-field-card="${field.id}"]`)
        if (!card) return
        card.scrollIntoView?.({ behavior: scrollBehavior(), block: "center" })
        card.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true })
      })()
    }
    onClose()
  }

  return (
    <div data-form-data className="flex flex-col gap-6">
      <TemplateVariablesEditor
        variables={draft.variables ?? variableBase}
        failed={exportQuery.isError}
        disabled={disabled}
        usesOf={usesOf}
        onChange={(next) => draft.setVariables(next, variableBase)}
      />
      <TemplatePresetsEditor
        presets={draft.presets ?? savedPresets}
        fields={fields.map((field) => ({ key: field.key, label: field.label.trim() || field.key }))}
        disabled={disabled}
        onChange={(next) => draft.setPresets(next, savedPresets)}
        onGoTo={goTo}
      />
    </div>
  )
}

export function TemplateFormDataButton({ draft, presets, onGoTo }: TemplateFormDataButtonProps) {
  const [open, setOpen] = useState(false)
  const afterClose = useAfterMenuClose()

  return (
    <>
      <Button type="button" variant="ghost" size="sm" disabled={!draft.editing} data-tour="template-data" onClick={() => setOpen(true)}>
        <Database data-icon="inline-start" aria-hidden="true" />
        Datos
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl" onCloseAutoFocus={afterClose.onCloseAutoFocus}>
          <DialogHeader>
            <DialogTitle>Datos y contenidos</DialogTitle>
            <DialogDescription>Los cambios se aplican al guardar la plantilla</DialogDescription>
          </DialogHeader>
          <TemplateFormDataPanel draft={draft} presets={presets} open={open} onGoTo={onGoTo} afterClose={afterClose.afterClose} onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}
