"use client"

import { type ReactNode } from "react"
import { useQuery, type QueryKey } from "@tanstack/react-query"
import { ApiError } from "@/api/client"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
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

export function DocumentPdf({ queryKey, load, title, missing, loading, keep = true, fileName, viewer }: DocumentPdfProps) {
  const pdf = useQuery({ queryKey, queryFn: load, staleTime: Infinity, gcTime: keep ? undefined : 0, refetchOnWindowFocus: false, retry: false })

  if (pdf.isError && isMissing(pdf.error)) return missing ?? <p className="rounded-lg border bg-card py-10 text-center text-sm text-muted-foreground">Todavía no hay un documento</p>
  if (pdf.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>No se pudo mostrar el documento</AlertDescription>
      </Alert>
    )
  }
  const waiting = loading ?? <LoadingSkeleton variant="template" />
  if (!pdf.data) return waiting
  if (viewer) return viewer(pdf.data)
  return <PdfJsViewer pdf={pdf.data} title={title} fileName={fileName} loading={waiting} />
}
