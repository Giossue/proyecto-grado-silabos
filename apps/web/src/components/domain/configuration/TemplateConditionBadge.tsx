"use client"

import { ListFilter, TriangleAlert, X } from "lucide-react"
import { conditionSourceOf, conditionSourcesBefore, conditionText, STALE_CONDITION } from "@/components/domain/configuration/templateConditionSources"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { conditionOf } from "@/lib/responseConditions"

type TemplateConditionTagProps = { fieldId: string; sectionId: string; draft: TemplateDraft }

const conditionState = (draft: TemplateDraft, sectionId: string, fieldId: string): { warning: string; shown: string } | null => {
  const field = draft.sections.find((section) => section.id === sectionId)?.fields.find((item) => item.id === fieldId)
  const condition = conditionOf(field?.show_if)
  if (!condition) return null
  const source = conditionSourceOf(condition, conditionSourcesBefore(draft.sections, fieldId))
  if (!source) return { warning: STALE_CONDITION, shown: STALE_CONDITION }
  const warning = draft.problems.find((item) => item.target === "field" && item.id === fieldId && item.path.endsWith(".show_if"))?.message ?? ""
  return { warning, shown: warning || conditionText(source, condition.options) }
}

export function TemplateConditionTag({ fieldId, sectionId, draft }: TemplateConditionTagProps) {
  const state = conditionState(draft, sectionId, fieldId)
  if (!state) return null

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Badge variant={state.warning ? "warning" : "secondary"} className="max-w-full" data-condition-tag={fieldId}>
        {state.warning ? <TriangleAlert aria-hidden="true" /> : <ListFilter aria-hidden="true" />}
        <span className="truncate">{state.shown}</span>
      </Badge>
      {state.warning ? (
        <Button type="button" variant="ghost" size="sm" disabled={!draft.editable} data-condition-remove onClick={() => draft.setFieldCondition(fieldId, null, [])}>
          <X data-icon="inline-start" aria-hidden="true" />
          Mostrar siempre
        </Button>
      ) : null}
    </div>
  )
}
