"use client"

import { Eye, TriangleAlert, X } from "lucide-react"
import { conditionSourceOf, conditionSourcesBefore, conditionText, ruleConditionText, STALE_CONDITION } from "@/components/domain/configuration/templateConditionSources"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { conditionOf } from "@/lib/responseConditions"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"

type TemplateConditionTagProps = { fieldId: string; sectionId: string; draft: TemplateDraft; variables?: TemplateVariable[] }

const conditionState = (draft: TemplateDraft, sectionId: string, fieldId: string, variables: TemplateVariable[]): { stale: boolean; shown: string } | null => {
  const field = draft.sections.find((section) => section.id === sectionId)?.fields.find((item) => item.id === fieldId)
  const condition = conditionOf(field?.show_if)
  if (!condition) return null
  const source = conditionSourceOf(condition, conditionSourcesBefore(draft.sections, fieldId))
  if (!source) return { stale: true, shown: STALE_CONDITION }
  const rule = draft.sections.flatMap((item) => item.fields).find((item) => item.id === source.field)?.segun
  if (rule?.dato) return { stale: false, shown: ruleConditionText(variables.find((variable) => variable.key === rule.dato)?.label ?? rule.dato, rule, source, condition.options) }
  return { stale: false, shown: conditionText(source, condition.options) }
}

export function TemplateConditionTag({ fieldId, sectionId, draft, variables = [] }: TemplateConditionTagProps) {
  const state = conditionState(draft, sectionId, fieldId, variables)
  if (!state) return null

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Badge variant={state.stale ? "warning" : "secondary"} className="max-w-full" data-condition-tag={fieldId}>
        {state.stale ? <TriangleAlert aria-hidden="true" /> : <Eye aria-hidden="true" />}
        <span className="truncate">{state.shown}</span>
      </Badge>
      {state.stale ? (
        <Button type="button" variant="ghost" size="sm" disabled={!draft.editable} data-condition-remove onClick={() => draft.setFieldCondition(fieldId, null, [])}>
          <X data-icon="inline-start" aria-hidden="true" />
          Mostrar siempre
        </Button>
      ) : null}
    </div>
  )
}
