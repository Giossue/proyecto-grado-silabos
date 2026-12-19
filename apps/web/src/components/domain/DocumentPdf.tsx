"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { useQuery, type QueryKey } from "@tanstack/react-query"
import { ApiError } from "@/api/client"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { openPdfWindow, showInPdfWindow } from "@/lib/openPdf"

type DocumentPdfProps = {
  queryKey: QueryKey
  load: () => Promise<Blob>
  title: string
  missing?: ReactNode
  loading?: ReactNode
  keep?: boolean
  toolbar?: boolean
  viewer?: (pdf: Blob) => ReactNode
}

const isMissing = (reason: unknown): boolean => reason instanceof ApiError && reason.status === 404

const openInWindow = (pdf: Blob): void => {
  const address = URL.createObjectURL(pdf)
  showInPdfWindow(openPdfWindow(), address)
  window.setTimeout(() => URL.revokeObjectURL(address), 60_000)
}

export function NativePdf({ pdf, title, toolbar = false }: { pdf: Blob; title: string; toolbar?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    if (!frame.current) return
    const address = URL.createObjectURL(pdf)
    frame.current.src = toolbar ? `${address}#view=FitH` : `${address}#toolbar=0&navpanes=0&view=FitH`
    return () => URL.revokeObjectURL(address)
  }, [pdf, toolbar])

  if (navigator.pdfViewerEnabled === false) {
    return (
      <div className="flex justify-center rounded-lg border bg-card py-10">
        <Button type="button" variant="outline" onClick={() => openInWindow(pdf)}>
          Abrir el documento
        </Button>
      </div>
    )
  }
  return <iframe ref={frame} title={title} className="h-[calc(100dvh-8rem)] min-h-120 w-full rounded-lg border bg-card" data-document-pdf />
}

export function DocumentPdf({ queryKey, load, title, missing, loading, keep = true, toolbar = false, viewer }: DocumentPdfProps) {
  const pdf = useQuery({ queryKey, queryFn: load, staleTime: Infinity, gcTime: keep ? undefined : 0, refetchOnWindowFocus: false, retry: false })

  if (pdf.isError && isMissing(pdf.error)) return missing ?? <p className="rounded-lg border bg-card py-10 text-center text-sm text-muted-foreground">Todavía no hay un documento</p>
  if (pdf.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No se pudo mostrar el documento</AlertDescription>
      </Alert>
    )
  }
  if (!pdf.data) return loading ?? <LoadingSkeleton variant="template" />
  if (viewer) return viewer(pdf.data)
  return <NativePdf pdf={pdf.data} title={title} toolbar={toolbar} />
}
