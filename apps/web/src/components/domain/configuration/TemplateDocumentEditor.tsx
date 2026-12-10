"use client"

import dynamic from "next/dynamic"
import { useMemo, type RefObject } from "react"
import { useQuery } from "@tanstack/react-query"
import { getTemplateDocument, getTemplateForm } from "@/api/template"
import type { WordEditorHandle } from "@/components/domain/configuration/TemplateWordEditor"
import { wordFields } from "@/components/domain/configuration/templateWordFields"
import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"

const NO_SYSTEM: TemplateVariable[] = []
const TemplateWordEditor = dynamic(() => import("@/components/domain/configuration/TemplateWordEditor"), {
  ssr: false,
  loading: ({ error }) =>
    error ? (
      <Alert variant="destructive">
        <AlertDescription>No se pudo abrir el editor del documento. Recargue la página</AlertDescription>
      </Alert>
    ) : (
      <Skeleton className="h-[70dvh] w-full" />
    ),
})

const BLANK_KEY = ["template", "document", "a4"] as const
const blankDocument = async (): Promise<Blob> => {
  const response = await fetch("/plantilla/documento-a4.docx")
  if (!response.ok) throw new Error("No se pudo cargar la hoja en blanco")
  return response.blob()
}

export const templateFormKey = (templateId: string) => ["template", "form", templateId] as const
export const templateDocumentKey = (templateId: string) => ["template", "document", templateId] as const

type TemplateDocumentEditorProps = {
  templateId: string
  sections: DraftSections
  variables?: TemplateVariable[]
  disabled: boolean
  onChange: () => void
  editorRef?: RefObject<WordEditorHandle | null>
}

export function TemplateDocumentEditor({ templateId, sections, variables = NO_SYSTEM, disabled, onChange, editorRef }: TemplateDocumentEditorProps) {
  const form = useQuery({ queryKey: templateFormKey(templateId), queryFn: () => getTemplateForm(templateId) })
  const hasDocument = form.data?.tiene_documento === true
  const saved = useQuery({ queryKey: templateDocumentKey(templateId), queryFn: () => getTemplateDocument(templateId), enabled: hasDocument, staleTime: Infinity })
  const blank = useQuery({ queryKey: BLANK_KEY, queryFn: blankDocument, enabled: form.isSuccess && !hasDocument, staleTime: Infinity })
  const fields = useMemo(() => wordFields(sections, variables), [sections, variables])
  const loading = form.isPending || (hasDocument ? saved.isPending : blank.isPending)
  const failed = form.isError || saved.isError || blank.isError

  return (
    <div className="flex w-full flex-col gap-3" data-template-document>
      <p className="text-sm text-muted-foreground">Arme el documento como en Word. Para poner una respuesta del formulario o un dato del sistema, escriba «{"{{"}» y elija el campo.</p>
      {failed ? (
        <Alert variant="destructive">
          <AlertDescription>No se pudo cargar el documento</AlertDescription>
        </Alert>
      ) : loading ? (
        <Skeleton className="h-[70dvh] w-full" />
      ) : (
        <div className="[&_.superdoc]:justify-center [&_.superdoc]:py-8 [&_.superdoc-template-builder-toolbar]:border-y [&_.superdoc-template-builder-toolbar]:bg-card [&_.superdoc-template-builder-editor]:h-auto! [&_.superdoc-template-builder-editor]:overflow-visible! [&_.superdoc-template-builder-toolbar]:sticky [&_.superdoc-template-builder-toolbar]:top-[45px] [&_.superdoc-template-builder-toolbar]:z-20 [&_.superdoc-page]:[outline:1px_solid_var(--border)]!" data-word-editor>
          <TemplateWordEditor handleRef={editorRef} fields={fields} source={(hasDocument ? saved.data : blank.data) ?? null} disabled={disabled} onChange={onChange} />
        </div>
      )}
    </div>
  )
}
