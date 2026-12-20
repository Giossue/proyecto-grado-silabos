"use client"

import { useQueryClient, type QueryKey } from "@tanstack/react-query"
import { Download } from "lucide-react"
import { useState } from "react"
import { ApiError } from "@/api/client"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/lib/toast"

type DownloadPdfButtonProps = {
  /** La misma llave y carga que usa el visor: si el PDF ya está en memoria, no se vuelve a pedir. */
  queryKey: QueryKey
  load: () => Promise<Blob>
  /** Nombre del archivo, sin «.pdf». */
  fileName: string
}

/**
 * «Descargar» de la cabecera de una pantalla con el PDF aprobado. El visor de PDF.js no lleva
 * botón de descargar: quien decide cuándo se puede descargar es la pantalla que muestra este botón.
 */
export function DownloadPdfButton({ queryKey, load, fileName }: DownloadPdfButtonProps) {
  const queryClient = useQueryClient()
  const [downloading, setDownloading] = useState(false)

  const download = async (): Promise<void> => {
    setDownloading(true)
    try {
      const pdf = await queryClient.fetchQuery({ queryKey, queryFn: load, staleTime: Infinity })
      const url = URL.createObjectURL(pdf)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `${fileName}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (reason) {
      toast.error(reason instanceof ApiError && reason.status === 409 ? "El documento se está preparando; inténtelo en unos segundos" : "No se pudo descargar el PDF")
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Button type="button" disabled={downloading} onClick={() => void download()}>
      {downloading ? <Spinner data-icon="inline-start" /> : <Download data-icon="inline-start" aria-hidden="true" />}
      Descargar
    </Button>
  )
}
