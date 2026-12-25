"use client"

import { ArrowLeft } from "lucide-react"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { roleHome } from "@/lib/routes"
import { sessionState } from "@/state/session"
import { settingsReturn } from "@/state/settingsReturn"

export function SettingsLayout({ notices = true, children }: { notices?: boolean; children?: ReactNode }) {
  const router = useRouter()
  const goBack = (): void => {
    router.push(settingsReturn.value ?? roleHome(sessionState.current.value?.active_role?.code))
  }

  return (
    <PageFrame
      title="Configuración"
      description={notices ? "Administre su cuenta, su seguridad y sus avisos" : "Administre su cuenta y su seguridad"}
      size="standard"
      eyebrow={<Button type="button" variant="link" className="h-auto px-0" onClick={goBack}><ArrowLeft aria-hidden="true" />Volver</Button>}
    >
      <div className="flex min-w-0 flex-col gap-4" data-settings-sections="">{children}</div>
    </PageFrame>
  )
}
