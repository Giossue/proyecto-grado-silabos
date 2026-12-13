"use client"

import { CornerDownRight, Plus } from "lucide-react"
import type { TemplateField } from "@/api/template"
import { questionName } from "@/components/domain/configuration/templateConditionSources"
import { blockEnd } from "@/components/domain/configuration/templateFormNesting"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { Button } from "@/components/ui/button"
import { conditionSources } from "@/lib/responseConditions"
import type { ResponseOption } from "@silabos/shared/lib/responseKinds"

type TemplateFormShownProps = {
  draft: TemplateDraft
  sectionId: string
  field: TemplateField
  option: ResponseOption
  onCreated: (id: string) => void
}

export function TemplateFormShown({ draft, sectionId, field, option, onCreated }: TemplateFormShownProps) {
  const [source] = conditionSources([field])
  if (!source) return null

  const shown = source.id === null ? [] : draft.sections.flatMap((section) => section.fields).filter(({ show_if }) => show_if?.response === source.id && show_if.options.includes(option.const))
  const create = (): void => {
    const fields = draft.sections.find((section) => section.id === sectionId)?.fields ?? []
    const place = blockEnd(fields, fields.findIndex((item) => item.id === field.id))
    const response = draft.claimSource(source)
    const created = response ? draft.addField(sectionId, place, { show_if: { response, options: [option.const] } }) : null
    if (created) onCreated(created)
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pl-12 text-sm text-muted-foreground" data-option-shows={option.const}>
      <CornerDownRight className="size-4 shrink-0" aria-hidden="true" />
      {shown.length > 0 ? <span className="min-w-0 break-words">Muestra {shown.map((item) => `«${questionName(item)}»`).join(", ")}</span> : null}
      <Button type="button" variant="ghost" size="sm" disabled={!draft.editable} aria-label={`Agregar una pregunta que sale con «${option.title}»`} onClick={create}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Agregar pregunta
      </Button>
    </div>
  )
}
