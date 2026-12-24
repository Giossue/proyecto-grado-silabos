import { ApiError } from "@/api/client"
import { downloadSupportDocument, viewSupportDocument, type SupportDocument } from "@/api/support-documents"
import { openPdfWindow, pdfViewerAddress, showInPdfWindow } from "@/lib/openPdf"
import { toast } from "@/lib/toast"

export const supportDocumentSize = (bytes: number): string =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

export const openSupportDocument = async (document: SupportDocument): Promise<void> => {
  const tab = openPdfWindow()
  try {
    const file = await viewSupportDocument(document.id)
    const url = URL.createObjectURL(file)
    showInPdfWindow(tab, file.type === "application/pdf" ? pdfViewerAddress(url) : url)
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (reason) {
    tab?.close()
    toast.error(reason instanceof ApiError ? reason.message : "No se pudo abrir el documento")
  }
}

export const saveSupportDocument = async (document: SupportDocument): Promise<void> => {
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
