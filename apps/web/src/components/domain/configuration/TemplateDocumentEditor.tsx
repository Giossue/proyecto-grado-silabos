"use client"

import dynamic from "next/dynamic"
import { useMemo, type RefObject } from "react"
import type { WordEditorHandle } from "@/components/domain/configuration/TemplateWordEditor"
import type { OfficeBack } from "@/components/domain/configuration/templateOfficeBar"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { wordFields } from "@/components/domain/configuration/templateWordFields"
import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"

const NO_SYSTEM: TemplateVariable[] = []
const TemplateWordEditor = dynamic(() => import("@/components/domain/configuration/TemplateWordEditor"), { ssr: false, loading: () => <div className="p-4 sm:p-6"><LoadingSkeleton variant="template" /></div> })

type TemplateDocumentEditorProps = {
  templateId: string
  sections: DraftSections
  variables?: TemplateVariable[]
  fullHeight?: boolean
  disabled?: boolean
  onChange: () => void
  onSave: () => void
  onBack: (place: OfficeBack) => void
  editorRef: RefObject<WordEditorHandle | null>
}

export function TemplateDocumentEditor({ templateId, sections, variables = NO_SYSTEM, fullHeight = false, disabled = false, onChange, onSave, onBack, editorRef }: TemplateDocumentEditorProps) {
  const fields = useMemo(() => wordFields(sections, variables), [sections, variables])
  const form = useMemo(() => formFromSections(sections), [sections])
  return (
    <div className={fullHeight ? "h-full" : "h-[calc(100dvh-6rem)] min-h-120"} data-template-document>
      <TemplateWordEditor templateId={templateId} fields={fields} form={form} disabled={disabled} onChange={onChange} onSave={onSave} onBack={onBack} handleRef={editorRef} />
    </div>
  )
}
