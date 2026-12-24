"use client"

import { Download } from "lucide-react"
import { useState } from "react"
import { ApiError } from "@/api/client"
import { downloadSupportDocument, type SupportDocument } from "@/api/support-documents"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/lib/toast"

const saveSupportDocument = async (document: SupportDocument): Promise<void> => {
  try {
    const url = URL.createObjectURL(await downloadSupportDocument(document.id))
    const link = window.document.createElement("a")
    link.href = url
    link.download = `${document.title}.pdf`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  } catch (reason) {
    toast.error(reason instanceof ApiError ? reason.message : "No se pudo descargar el documento")
  }
}

export function SupportDocumentDownloadButton({ document }: { document: SupportDocument }) {
  const [busy, setBusy] = useState(false)

  const download = async (): Promise<void> => {
    setBusy(true)
    try {
      await saveSupportDocument(document)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" aria-label={`Descargar ${document.title}`} disabled={busy} onClick={() => void download()}>
      {busy ? <Spinner data-icon="inline-start" /> : <Download data-icon="inline-start" aria-hidden="true" />}
      Descargar
    </Button>
  )
}
