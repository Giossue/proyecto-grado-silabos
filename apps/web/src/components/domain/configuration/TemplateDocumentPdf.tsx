"use client"

import { getTemplateExamplePdf, getTemplatePdf } from "@/api/template"
import { DocumentPdf } from "@/components/domain/DocumentPdf"

export const templatePdfKey = (templateId: string) => ["template", "pdf", templateId] as const

export const templateExampleKey = (templateId: string, cases: Record<string, string>) =>
  [...templatePdfKey(templateId), "ejemplo", JSON.stringify(Object.entries(cases).toSorted(([first], [second]) => first.localeCompare(second)))] as const

export const templateCasesKey = (templateId: string) => [...templatePdfKey(templateId), "casos"] as const

type TemplateDocumentPdfProps = { templateId: string; example?: boolean; cases?: Record<string, string> }

export function TemplateDocumentPdf({ templateId, example = false, cases = {} }: TemplateDocumentPdfProps) {
  if (example) {
    return <DocumentPdf queryKey={templateExampleKey(templateId, cases)} load={() => getTemplateExamplePdf(templateId, cases)} title="Documento de la plantilla con ejemplo" keep />
  }
  return <DocumentPdf queryKey={templatePdfKey(templateId)} load={() => getTemplatePdf(templateId)} title="Documento de la plantilla" keep />
}
