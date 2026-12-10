"use client"

import dynamic from "next/dynamic"
import { useMemo, type RefObject } from "react"
import type { WordEditorHandle } from "@/components/domain/configuration/TemplateWordEditor"
import { wordFields } from "@/components/domain/configuration/templateWordFields"
import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"

const NO_SYSTEM: TemplateVariable[] = []
const TemplateWordEditor = dynamic(() => import("@/components/domain/configuration/TemplateWordEditor"), { ssr: false, loading: () => <LoadingSkeleton variant="template" /> })

type TemplateDocumentEditorProps = {
  templateId: string
  sections: DraftSections
  variables?: TemplateVariable[]
  disabled?: boolean
  onChange: () => void
  onSave: () => void
  editorRef: RefObject<WordEditorHandle | null>
}

export function TemplateDocumentEditor({ templateId, sections, variables = NO_SYSTEM, disabled = false, onChange, onSave, editorRef }: TemplateDocumentEditorProps) {
  const fields = useMemo(() => wordFields(sections, variables), [sections, variables])
  return (
    <div className="h-[calc(100dvh-8rem)] min-h-120" data-template-document>
      <TemplateWordEditor templateId={templateId} fields={fields} disabled={disabled} onChange={onChange} onSave={onSave} handleRef={editorRef} />
    </div>
  )
}
