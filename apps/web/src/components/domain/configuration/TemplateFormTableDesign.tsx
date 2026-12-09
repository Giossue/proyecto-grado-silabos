"use client"

import { Check, Undo2, X } from "lucide-react"
import { useId, useState } from "react"
import type { DesignedTable, RepeatableTableDesign, TemplateField } from "@/api/template"
import { TableDesignFields, useTableDesign, type EarlierList, type TableShape } from "@/components/domain/configuration/TemplateTableDesigner"
import { useStableCallback } from "@/components/domain/configuration/useStableCallback"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { templateRuntime } from "@/lib/blocks/runtime"
import type { Choice } from "@/lib/templateLayout"
import { toast } from "@/lib/toast"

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
  const [shown, setShown] = useState(designText)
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
    onUnchanged: () => toast.info("No hay cambios que aplicar"),
  })
  const disabled = !draft.editable

  if (shown !== designText) {
    setShown(designText)
    table.reset()
  }

  return (
    <form noValidate className="flex flex-col gap-6" data-card-table onSubmit={table.submit}>
      <TableDesignFields id={id} table={table} variables={variables} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {table.creating ? (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            <X data-icon="inline-start" aria-hidden="true" />
            Cancelar
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" disabled={table.busy} onClick={table.reset}>
            <Undo2 data-icon="inline-start" aria-hidden="true" />
            Descartar
          </Button>
        )}
        <Button type="submit" size="sm" disabled={table.busy || disabled} data-table-apply>
          {table.busy ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" aria-hidden="true" />}
          {table.creating ? (table.entries ? "Insertar lista" : "Insertar tabla") : "Aplicar cambios"}
        </Button>
      </div>
    </form>
  )
}
