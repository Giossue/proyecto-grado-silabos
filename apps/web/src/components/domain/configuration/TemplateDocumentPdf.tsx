"use client"

import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ApiError } from "@/api/client"
import { getTemplatePdf, previewTemplateDocument } from "@/api/template"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"

export const templatePdfKey = (templateId: string) => ["template", "pdf", templateId] as const

type TemplateDocumentPdfProps = {
  templateId: string
  exportDocument?: () => Promise<Blob | null>
}

const missing = (reason: unknown): boolean => reason instanceof ApiError && reason.status === 404

export function TemplateDocumentPdf({ templateId, exportDocument }: TemplateDocumentPdfProps) {
  const [opening] = useState(() => (exportDocument ? Date.now() : "guardado"))
  const pdf = useQuery({
    queryKey: [...templatePdfKey(templateId), opening],
    queryFn: async () => {
      const file = await exportDocument?.()
      return file ? previewTemplateDocument(templateId, file) : getTemplatePdf(templateId)
    },
    staleTime: Infinity,
    gcTime: exportDocument ? 0 : undefined,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    if (!pdf.data || !frame.current) return
    const address = URL.createObjectURL(pdf.data)
    frame.current.src = `${address}#toolbar=0&navpanes=0&view=FitH`
    return () => URL.revokeObjectURL(address)
  }, [pdf.data])

  if (pdf.isError && missing(pdf.error)) return <p className="rounded-lg border bg-card py-10 text-center text-sm text-muted-foreground">Todavía no hay un documento</p>
  if (pdf.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No se pudo mostrar el documento</AlertDescription>
      </Alert>
    )
  }
  if (!pdf.data) return <LoadingSkeleton variant="template" />
  return <iframe ref={frame} title="Documento de la plantilla" className="h-[calc(100dvh-8rem)] min-h-120 w-full rounded-lg border bg-card" data-template-pdf />
}
