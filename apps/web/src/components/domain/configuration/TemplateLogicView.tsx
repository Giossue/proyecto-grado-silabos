"use client"

import { Fragment } from "react"
import { TemplateConditionTag } from "@/components/domain/configuration/TemplateConditionBadge"
import { nestingOf } from "@/components/domain/configuration/templateFormNesting"
import type { TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { cn } from "@/lib/utils"
import { conditionOf } from "@/lib/responseConditions"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"

type TemplateLogicViewProps = { draft: TemplateDraft; variables?: TemplateVariable[] }

export function TemplateLogicView({ draft, variables = [] }: TemplateLogicViewProps) {
  const sections = draft.shownSections
  return (
    <div className="flex flex-col gap-6" data-logic-view>
      {sections.map((section, sectionIndex) => (
        <section key={section.id} className="flex flex-col gap-2 rounded-lg border bg-card p-4 sm:p-6" data-logic-section={section.id}>
          <h2 className="text-base font-semibold">{section.title.trim() || `Sección ${sectionIndex + 1}`}</h2>
          <div className="flex flex-col divide-y">
            {section.fields.map((field, index) =>
              field.quien_llena === "institucional" ? null : (
                <Fragment key={field.id}>
                  <div className={cn("flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4")} style={{ paddingLeft: `${nestingOf(section.fields, index) * 1.5}rem` }} data-logic-row={field.id}>
                    <span className="min-w-0 text-sm font-medium">{field.label.trim() || "Pregunta sin nombre"}</span>
                    {conditionOf(field.show_if) ? (
                      <TemplateConditionTag fieldId={field.id} sectionId={section.id} draft={draft} variables={variables} removable />
                    ) : (
                      <span className="text-sm text-muted-foreground" data-logic-always>Siempre se muestra</span>
                    )}
                  </div>
                </Fragment>
              ),
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
