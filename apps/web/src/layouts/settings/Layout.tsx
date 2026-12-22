"use client"

import { ArrowLeft } from "lucide-react"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { roleHome } from "@/lib/routes"
import { sessionState } from "@/state/session"
import { settingsReturn } from "@/state/settingsReturn"

export function SettingsLayout({ children }: { children?: ReactNode }) {
  const router = useRouter()
  const goBack = (): void => {
    router.push(settingsReturn.value ?? roleHome(sessionState.current.value?.active_role?.code))
  }

  return (
    <PageFrame
      title="Configuración"
      description="Administre su cuenta, su seguridad y sus avisos"
      size="wide"
      eyebrow={<Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={goBack}><ArrowLeft aria-hidden="true" />Volver</Button>}
    >
      <div className="@container min-w-0">
        <div className="grid min-w-0 gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3" data-settings-grid="">{children}</div>
      </div>
    </PageFrame>
  )
}
