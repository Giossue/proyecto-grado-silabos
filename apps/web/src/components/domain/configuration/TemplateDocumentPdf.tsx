"use client"

import { getTemplatePdf } from "@/api/template"
import { DocumentPdf } from "@/components/domain/DocumentPdf"

export const templatePdfKey = (templateId: string) => ["template", "pdf", templateId] as const

export function TemplateDocumentPdf({ templateId }: { templateId: string }) {
  return <DocumentPdf queryKey={templatePdfKey(templateId)} load={() => getTemplatePdf(templateId)} title="Documento de la plantilla" keep />
}
