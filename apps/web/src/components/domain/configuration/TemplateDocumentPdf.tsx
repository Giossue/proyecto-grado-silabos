"use client"

import { useState } from "react"
import { getTemplatePdf, previewTemplateDocument } from "@/api/template"
import { DocumentPdf } from "@/components/domain/DocumentPdf"

export const templatePdfKey = (templateId: string) => ["template", "pdf", templateId] as const

type TemplateDocumentPdfProps = {
  templateId: string
  exportDocument?: () => Promise<Blob | null>
}

export function TemplateDocumentPdf({ templateId, exportDocument }: TemplateDocumentPdfProps) {
  const [opening] = useState(() => (exportDocument ? Date.now() : "guardado"))
  const load = async (): Promise<Blob> => {
    const file = await exportDocument?.()
    return file ? previewTemplateDocument(templateId, file) : getTemplatePdf(templateId)
  }

  return <DocumentPdf queryKey={[...templatePdfKey(templateId), opening]} load={load} title="Documento de la plantilla" keep={!exportDocument} />
}
