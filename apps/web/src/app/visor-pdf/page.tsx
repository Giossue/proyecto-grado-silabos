"use client"

import { useQuery } from "@tanstack/react-query"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { PdfJsViewer } from "@/components/domain/PdfJsViewer"
import { PreviewLoading } from "@/components/domain/loading/PreviewLoading"

const GONE = "El documento ya no está disponible. Ciérrelo y ábralo otra vez"

const ownFile = (address: string): boolean => typeof window !== "undefined" && address.startsWith(`blob:${window.location.origin}/`)

function PdfViewer() {
  const address = useSearchParams().get("archivo") ?? ""
  const valid = ownFile(address)
  const file = useQuery({ queryKey: ["visor-pdf", address], queryFn: async () => (await fetch(address)).blob(), enabled: valid, retry: false, staleTime: Infinity })

  if (!valid || file.isError) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <FeedbackAlert message={GONE} />
      </div>
    )
  }
  if (!file.data) return <PreviewLoading />
  return <PdfJsViewer pdf={file.data} title="Documento" loading={<PreviewLoading />} className="h-dvh" />
}

export default function PdfViewerPage() {
  return (
    <Suspense fallback={<PreviewLoading />}>
      <PdfViewer />
    </Suspense>
  )
}
