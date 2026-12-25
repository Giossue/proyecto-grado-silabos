"use client"

import { useQuery } from "@tanstack/react-query"
import { useSearchParams } from "next/navigation"
import { Suspense, useEffect } from "react"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { PdfJsViewer } from "@/components/domain/PdfJsViewer"
import { PreviewLoading } from "@/components/domain/loading/PreviewLoading"
import { paths } from "@/lib/routes"
import { onSessionEnd, recordSharedActivity, watchActivity } from "@/lib/sessionActivity"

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

/** La ventana del PDF cuenta como actividad de la sesión, y se cierra cuando la sesión termina. */
const useSessionWindow = (): void => {
  useEffect(() => {
    const activity = watchActivity(recordSharedActivity)
    const timer = window.setInterval(activity.scan, 1000)
    const forget = onSessionEnd(() => {
      window.close()
      window.location.replace(paths.login)
    })
    return () => {
      window.clearInterval(timer)
      activity.stop()
      forget()
    }
  }, [])
}

export default function PdfViewerPage() {
  useSessionWindow()
  return (
    <Suspense fallback={<PreviewLoading />}>
      <PdfViewer />
    </Suspense>
  )
}
