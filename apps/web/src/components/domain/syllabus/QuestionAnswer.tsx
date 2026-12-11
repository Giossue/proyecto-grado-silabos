"use client"

import type { SyllabusField } from "@/api/syllabi"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { FreeTextEditor } from "@/components/domain/syllabus/FreeTextEditor"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { responseOf, textOf, withAnswer } from "@/lib/questionAnswers"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type QuestionAnswerProps = {
  id: string
  field: SyllabusField
  label: string
  describedBy?: string
  disabled?: boolean
  onValueChange: (value: DocumentNode) => void
}

export function QuestionAnswer({ id, field, label, describedBy, disabled = false, onValueChange }: QuestionAnswerProps) {
  const { template } = field
  if (!template) return <FreeTextContent value={field.document ?? field.value} emptyText="Sin completar" />

  const response = responseOf(field)
  if (!response) {
    return (
      <FreeTextEditor
        id={id}
        describedBy={describedBy}
        plainPaste
        label={label}
        value={textOf(field)}
        disabled={disabled}
        allowTables={false}
        onValueChange={onValueChange}
      />
    )
  }

  return (
    <div id={id} className="flex min-w-0 flex-col gap-4 text-sm" role="group" aria-label={label} aria-describedby={describedBy}>
      <ResponseAnswer attrs={response} label={label} disabled={disabled} onValueChange={(answer) => onValueChange(withAnswer(template, answer))} />
    </div>
  )
}
