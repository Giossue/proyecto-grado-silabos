"use client"

import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { getTemplateForm } from "@/api/template"
import { documentFromSections, documentVariablesFor, isEmptyDocument, toEditorDocument } from "@/components/domain/configuration/templateDocumentJson"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { FreeTextEditor } from "@/components/domain/syllabus/FreeTextEditor"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import type { DocumentNode, TemplateVariable } from "@silabos/shared/lib/templateDocument"

const SHEET_WIDTH = 794
const NO_SYSTEM: TemplateVariable[] = []

export const templateFormKey = (templateId: string) => ["template", "form", templateId] as const

type TemplateDocumentEditorProps = {
  templateId: string
  sections: DraftSections
  value: DocumentNode | null
  variables?: TemplateVariable[]
  disabled: boolean
  onChange: (value: DocumentNode) => void
}

export function TemplateDocumentEditor({ templateId, sections, value, variables = NO_SYSTEM, disabled, onChange }: TemplateDocumentEditorProps) {
  const saved = useQuery({ queryKey: templateFormKey(templateId), queryFn: () => getTemplateForm(templateId) })
  const form = useMemo(() => formFromSections(sections, () => false), [sections])
  const editorVariables = useMemo(() => documentVariablesFor(form, variables), [form, variables])
  const groups = useMemo(
    () => [
      { label: "Respuestas del formulario", keys: editorVariables.filter((variable) => variable.key.startsWith("formulario:")).map((variable) => variable.key) },
      { label: "Datos del sistema", keys: editorVariables.filter((variable) => variable.key.startsWith("sistema:")).map((variable) => variable.key) },
    ],
    [editorVariables],
  )
  const initial = useMemo(() => {
    const documento = saved.data?.documento
    if (!documento) return null
    return toEditorDocument(isEmptyDocument(documento) ? documentFromSections(sections, form) : documento)
  }, [saved.data, sections, form])

  return (
    <div className="mx-auto flex w-full flex-col gap-3" style={{ maxWidth: `${SHEET_WIDTH}px` }} data-template-document>
      <p className="text-sm text-muted-foreground">Escriba el documento como en Word. Con «/» o con el botón «Insertar respuesta o dato» agrega una respuesta del formulario o un dato del sistema.</p>
      {saved.isError ? (
        <Alert variant="destructive">
          <AlertDescription>No se pudo cargar el documento</AlertDescription>
        </Alert>
      ) : !initial && !value ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <div className="rounded-md border bg-card px-10 py-12 shadow-sm">
          <FreeTextEditor id="template-document" label="Documento del sílabo" value={value ?? initial} onValueChange={onChange} variables={editorVariables} variablesLabel="Insertar respuesta o dato" variableGroups={groups} allowTables align disabled={disabled} />
        </div>
      )}
    </div>
  )
}
