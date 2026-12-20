"use client"

import { type ReactNode } from "react"
import { useQuery, type QueryKey } from "@tanstack/react-query"
import { ApiError } from "@/api/client"
import { PreviewLoading } from "@/components/domain/loading/PreviewLoading"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { PdfJsViewer } from "@/components/domain/PdfJsViewer"

type DocumentPdfProps = {
  queryKey: QueryKey
  load: () => Promise<Blob>
  title: string
  missing?: ReactNode
  loading?: ReactNode
  keep?: boolean
  fileName?: string
  viewer?: (pdf: Blob) => ReactNode
}

const isMissing = (reason: unknown): boolean => reason instanceof ApiError && reason.status === 404

/** El servidor contesta 409 mientras prepara el PDF del sílabo aprobado; se vuelve a preguntar hasta que esté listo. */
const isPreparing = (reason: unknown): boolean => reason instanceof ApiError && reason.status === 409

const PREPARING_POLL_MS = 3000

export function DocumentPdf({ queryKey, load, title, missing, loading, keep = true, fileName, viewer }: DocumentPdfProps) {
  const pdf = useQuery({ queryKey, queryFn: load, staleTime: Infinity, gcTime: keep ? undefined : 0, refetchOnWindowFocus: false, retry: false, refetchInterval: (query) => (isPreparing(query.state.error) ? PREPARING_POLL_MS : false) })

  if (pdf.isError && isMissing(pdf.error)) return missing ?? <p className="rounded-lg border bg-card py-10 text-center text-sm text-muted-foreground">Todavía no hay un documento</p>
  if (pdf.isError && isPreparing(pdf.error)) {
    return (
      <div role="status" aria-live="polite" className="relative">
        {loading ?? <PreviewLoading />}
        <p className="mt-3 text-center text-sm text-muted-foreground">Preparando el documento…</p>
      </div>
    )
  }
  if (pdf.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No se pudo mostrar el documento</AlertDescription>
      </Alert>
    )
  }
  const waiting = loading ?? <PreviewLoading />
  if (!pdf.data) return waiting
  if (viewer) return viewer(pdf.data)
  return <PdfJsViewer pdf={pdf.data} title={title} fileName={fileName} loading={waiting} />
}
