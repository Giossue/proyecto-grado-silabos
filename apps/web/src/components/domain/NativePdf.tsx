"use client"

import { useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { openPdfWindow, showInPdfWindow } from "@/lib/openPdf"

const openInWindow = (pdf: Blob): void => {
  const address = URL.createObjectURL(pdf)
  showInPdfWindow(openPdfWindow(), address)
  window.setTimeout(() => URL.revokeObjectURL(address), 60_000)
}

export function NativePdf({ pdf, title }: { pdf: Blob; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    if (!frame.current) return
    const address = URL.createObjectURL(pdf)
    frame.current.src = `${address}#view=FitH`
    return () => URL.revokeObjectURL(address)
  }, [pdf])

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
