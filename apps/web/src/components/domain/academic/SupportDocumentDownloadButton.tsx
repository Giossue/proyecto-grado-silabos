"use client"

import { Download } from "lucide-react"
import { useState, type ComponentProps } from "react"
import { ApiError } from "@/api/client"
import { downloadSupportDocument, type SupportDocument } from "@/api/support-documents"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/lib/toast"

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
}

export const saveSupportDocument = async (document: SupportDocument): Promise<void> => {
  try {
    const file = await downloadSupportDocument(document.id)
    const extension = EXTENSIONS[file.type.split(";")[0].trim()]
    const url = URL.createObjectURL(file)
    const link = window.document.createElement("a")
    link.href = url
    link.download = extension ? `${document.title}.${extension}` : document.title
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  } catch (reason) {
    toast.error(reason instanceof ApiError ? reason.message : "No se pudo descargar el documento")
  }
}

type SupportDocumentDownloadButtonProps = Omit<ComponentProps<typeof Button>, "children" | "onClick"> & {
  document: SupportDocument
  iconOnly?: boolean
}

export function SupportDocumentDownloadButton({ document, iconOnly = false, ...props }: SupportDocumentDownloadButtonProps) {
  const [busy, setBusy] = useState(false)

  const download = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await saveSupportDocument(document)
    } finally {
      setBusy(false)
    }
  }

  return iconOnly ? (
    <Button {...props} type="button" variant="ghost" size="icon-sm" aria-label={`Descargar ${document.title}`} disabled={busy} onClick={() => void download()}>
      {busy ? <Spinner /> : <Download aria-hidden="true" />}
    </Button>
  ) : (
    <Button {...props} type="button" variant="outline" size="sm" aria-label={`Descargar ${document.title}`} disabled={busy} onClick={() => void download()}>
      {busy ? <Spinner data-icon="inline-start" /> : <Download data-icon="inline-start" aria-hidden="true" />}
      Descargar
    </Button>
  )
}
