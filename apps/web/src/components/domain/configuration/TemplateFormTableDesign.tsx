"use client"

import { useEffect, useId, useRef } from "react"
import { useWatch } from "react-hook-form"
import type { DesignedTable, RepeatableTableDesign, TemplateField } from "@/api/template"
import { TableDesignFields, useTableDesign, type EarlierList, type TableShape } from "@/components/domain/configuration/TemplateTableDesigner"
import { useStableCallback } from "@/components/domain/configuration/useStableCallback"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { templateRuntime } from "@/lib/blocks/runtime"
import type { Choice } from "@/lib/templateLayout"

type TemplateFormTableDesignProps = {
  draft: TemplateDraft
  field: TemplateField
  design: RepeatableTableDesign | null
  shape?: TableShape
  lists?: EarlierList[]
  variables?: Choice[]
  onCancel?: () => void
  onCreated?: () => void
}

export function TemplateFormTableDesign({ draft, field, design, shape, lists, variables, onCancel, onCreated }: TemplateFormTableDesignProps) {
  const id = useId()
  const designText = JSON.stringify(design)
  const shown = useRef(designText)
  const applied = useStableCallback((table: DesignedTable, created: boolean): void => {
    draft.applyTable(table, created ? field : null, created)
    if (created) onCreated?.()
  })
  const table = useTableDesign({
    templateId: draft.templateId,
    design,
    shape,
    lists,
    takenKinds: Object.keys(templateRuntime().definition?.blocks ?? {}),
    onApplied: applied,
    onUnchanged: () => {},
  })
  const disabled = !draft.editable

  const { reset } = table
  useEffect(() => {
    if (shown.current === designText) return
    shown.current = designText
    reset()
  }, [designText, reset])

  const values = JSON.stringify(useWatch({ control: table.form.control }))
  const dirty = table.form.formState.isDirty
  const { creating, applyNow } = table
  const tried = useRef(values)
  const started = useRef(false)
  const { form, entries } = table
  useEffect(() => {
    if (!creating || started.current || disabled) return
    started.current = true
    form.setValue("label", field.label.trim() || (entries ? "Respuestas" : "Tabla"), { shouldDirty: true })
    if (entries) form.setValue("item", "respuesta", { shouldDirty: true })
    applyNow()
  }, [creating, disabled, form, field.label, entries, applyNow])
  useEffect(() => {
    if (disabled || !dirty || tried.current === values) return
    const timer = setTimeout(() => {
      tried.current = values
      applyNow()
    }, 700)
    return () => clearTimeout(timer)
  }, [values, dirty, creating, disabled, applyNow])

  return (
    <form noValidate className="flex flex-col gap-6" data-card-table onSubmit={table.submit}>
      <TableDesignFields id={id} table={table} variables={variables} />
    </form>
  )
}
